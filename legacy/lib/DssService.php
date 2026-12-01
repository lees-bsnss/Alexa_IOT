<?php
/**
 * DSS calculation for the existing PHP backend.
 * HT uses seven days of actual fill_history: accumulated positive fill changes
 * per elapsed day, normalized against the fastest of the three compartments.
 * Bins with fewer than two readings use the approved neutral score of 50 and
 * are explicitly marked insufficient_history.
 */
function dssRecommendation(float $score): string {
    if ($score >= 80) return 'Collect Immediately';
    if ($score >= 60) return 'High Priority';
    if ($score >= 40) return 'Moderate Priority';
    return 'Low Priority';
}

/**
 * Actionable collection message per compartment, driven by the actual
 * Priority Score band and real fill level. "Nearly full" lang kung ang
 * fill level mismo ang motugi ana.
 */
function dssRecommendationMessage(string $wasteType, float $ps, float $fl): string {
    $comp = $wasteType !== '' ? $wasteType : 'Waste';
    $flTxt = number_format($fl, 1) . '%';
    if ($ps >= 80) {
        $state = $fl >= 75 ? "is nearly full ({$flTxt})" : "has reached critical collection priority ({$flTxt} full)";
        return "COLLECT IMMEDIATELY: The {$comp} compartment {$state} and needs to be collected immediately to prevent overflow.";
    }
    if ($ps >= 60) {
        return "HIGH PRIORITY: The {$comp} compartment is filling up ({$flTxt} full). Please schedule waste collection as soon as possible.";
    }
    if ($ps >= 40) {
        return "MODERATE PRIORITY: The {$comp} compartment is accumulating waste ({$flTxt} full). Monitor its fill level and prepare for collection.";
    }
    return "LOW PRIORITY: The {$comp} compartment still has sufficient capacity ({$flTxt} full). No immediate collection is required.";
}

function dssTrendRates(PDO $pdo): array {
    $bins = $pdo->query('SELECT id FROM bins ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
    $cutoff = (new DateTimeImmutable('-7 days'))->format('Y-m-d H:i:s');
    $rates = [];
    foreach ($bins as $binId) {
        $stmt = $pdo->prepare('SELECT fill_percent, recorded_at FROM fill_history WHERE bin_id = ? AND recorded_at >= ? ORDER BY recorded_at ASC');
        $stmt->execute([$binId, $cutoff]);
        $rows = $stmt->fetchAll();
        if (count($rows) < 2) {
            $rates[$binId] = null;
            continue;
        }
        $increase = 0.0;
        for ($i = 1; $i < count($rows); $i++) {
            $increase += max(0, (float)$rows[$i]['fill_percent'] - (float)$rows[$i - 1]['fill_percent']);
        }
        $start = new DateTimeImmutable($rows[0]['recorded_at']);
        $end = new DateTimeImmutable($rows[count($rows) - 1]['recorded_at']);
        $days = max(1 / 24, ($end->getTimestamp() - $start->getTimestamp()) / 86400);
        $rates[$binId] = $increase / $days;
    }
    return $rates;
}

function calculateDssPriorities(PDO $pdo, bool $persist = false): array {
    // A bin without a sensor history has no verified fill reading. Excluding it
    // prevents the schema default (0%) from being presented as live IoT data.
    $bins = $pdo->query('SELECT b.id, b.name, b.waste_type, b.fill_percent, b.status, b.updated_at
                         FROM bins b
                         WHERE EXISTS (SELECT 1 FROM fill_history f WHERE f.bin_id = b.id)
                         ORDER BY b.id')->fetchAll();
    $rates = dssTrendRates($pdo);
    $maxRate = max(array_filter($rates, static fn($rate) => $rate !== null) ?: [0]);
    $results = [];
    foreach ($bins as $bin) {
        $rate = $rates[$bin['id']] ?? null;
        $sufficient = $rate !== null && $maxRate > 0;
        $ht = $sufficient ? ($rate / $maxRate) * 100 : 50.0;
        $fl = max(0, min(100, (float)$bin['fill_percent']));
        $ps = round((0.70 * $fl) + (0.30 * $ht), 2);
        $recommendation = dssRecommendation($ps);
        $result = [
            'bin_id' => (int)$bin['id'], 'bin_name' => $bin['name'], 'waste_type' => $bin['waste_type'],
            'current_fill_level' => round($fl, 2), 'historical_trend_score' => round($ht, 2),
            'historical_rate_per_day' => $rate === null ? null : round($rate, 2),
            'trend_status' => $sufficient ? 'calculated' : 'insufficient_history',
            'priority_score' => $ps, 'collection_recommendation' => $recommendation,
            'recommendation_message' => dssRecommendationMessage((string)$bin['waste_type'], $ps, $fl),
            'bin_status' => $bin['status'], 'last_updated' => $bin['updated_at'],
        ];
        if ($persist) {
            $save = $pdo->prepare('INSERT INTO priority_score_history (bin_id, fill_level, historical_trend_score, priority_score, recommendation, trend_status) VALUES (?,?,?,?,?,?)');
            $save->execute([$bin['id'], $fl, $ht, $ps, $recommendation, $result['trend_status']]);
        }
        $results[] = $result;
    }
    usort($results, static fn($a, $b) => $b['priority_score'] <=> $a['priority_score']);
    foreach ($results as $index => &$result) $result['rank'] = $index + 1;
    unset($result);
    return $results;
}

/**
 * I-sync ang DSS priority alerts human saAlerts module.
 * Isang active alert lang per compartment (dedup); updated in-place pag-
 * mausab ang Priority Score, ug i-resolve kung mubu na sa Moderate.
 *
 * Tiers (pareho sa capstone paper):
 *   PS 80-100 -> critical  "Collect Immediately"   -> alert
 *   PS 60-79  -> high      "High Priority"         -> alert
 *   PS 40-59  -> moderate  monitoring sa DSS dashboard lang, walay alert
 *   PS <40    -> low       walay alert; existing active alert i-resolve
 */
function syncDssAlerts(PDO $pdo, array $results): void {
    $find = $pdo->prepare("SELECT id, status, priority, description FROM alerts
                           WHERE alert_type = 'dss_priority' AND bin_id = ?
                           AND status IN ('open','acknowledged') LIMIT 1");
    $insert = $pdo->prepare("INSERT INTO alerts (alert_type, description, bin_id, priority, status)
                             VALUES ('dss_priority', ?, ?, ?, 'open')");
    $update = $pdo->prepare("UPDATE alerts SET description = ?, priority = ? WHERE id = ?");
    $resolve = $pdo->prepare("UPDATE alerts SET status = 'resolved', resolved_at = NOW(),
                              resolution_note = ? WHERE id = ? AND status IN ('open','acknowledged')");

    foreach ($results as $r) {
        $binId = (int)($r['bin_id'] ?? 0);
        if ($binId <= 0) continue;
        $ps = (float)($r['priority_score'] ?? 0);
        $fl = (float)($r['current_fill_level'] ?? 0);
        $ht = (float)($r['historical_trend_score'] ?? 0);

        $find->execute([$binId]);
        $active = $find->fetch();

        $compartmentName = $r['bin_name'] ?? ('Bin ' . $binId);
        $stream = $r['waste_type'] ?? 'Waste';

        if ($ps >= 80) {
            $priority = 'critical'; $class = 'Collect Immediately';
            $headline = "Immediate Collection Required - The {$compartmentName} compartment has reached a critical collection priority. Please collect the waste.";
            $recommendation = 'Collect the waste immediately.';
        } elseif ($ps >= 60) {
            $priority = 'high'; $class = 'High Priority';
            $headline = "High Collection Priority - The {$compartmentName} compartment requires waste collection soon.";
            $recommendation = 'Schedule waste collection as soon as possible.';
        } else {
            // Moderate (40-59) ug Low (<40): DSS dashboard lang, walay urgent
            // collection notification. I-resolve ang active DSS alert.
            if ($active) {
                $band = $ps >= 40 ? 'Moderate Priority' : 'Low Priority';
                $resolve->execute(["Priority decreased to {$band} (PS " . number_format($ps, 1) . "). Auto-resolved by DSS.", $active['id']]);
            }
            continue;
        }

        $description = "DSS Priority Alert - {$stream} compartment ({$compartmentName}). " . $headline . " " .
            "Fill level: " . number_format($fl, 1) . "%. Historical trend score: " . number_format($ht, 1) . ". " .
            "Priority Score: " . number_format($ps, 1) . ". Classification: {$class}. Recommendation: {$recommendation}";
        $description = substr($description, 0, 500);

        if ($active) {
            // Update na lang ang existing active alert (preserve status/timestamps/history)
            if ($active['description'] !== $description || $active['priority'] !== $priority) {
                $update->execute([$description, $priority, $active['id']]);
            }
        } else {
            $insert->execute([$description, $binId, $priority]);
        }
    }
}
