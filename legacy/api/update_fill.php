<?php
// api/update_fill.php - POST gikan sa ESP32 (3 ultrasonic sensors + sort events)
// JSON: { "fills": [ { "waste_type":"Paper","distance_cm":12.5 }, ... ],
//         "event": { "device_id":"waste-sorter-1", "label":"plastic",
//                    "confidence":87, "outcome":"sorted|low_confidence|unclassified",
//                    "bin":"plastic", "uptime_ms":12345 } }
// O { "waste_type":"Paper","distance_cm":12.5,"bin_height_cm":60 }
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/constants.php';
require_once __DIR__ . '/../lib/AlertService.php';
require_once __DIR__ . '/../lib/DssService.php';

function statusFor(float $pct): string {
    if ($pct >= 95) return 'Full';
    if ($pct >= 75) return 'Near Full';
    return 'Normal';
}

// Isulat ang classification event nga gi-report sa ESP32 Dev Module.
// Ang backend mo-verify balik sa outcome - dili lang mosalig sa device.
function recordDeviceEvent(PDO $pdo, array $ev): array {
    $label = strtolower(trim((string)($ev['label'] ?? '')));
    $conf = isset($ev['confidence']) ? (float)$ev['confidence'] : -1.0;
    $outcome = (string)($ev['outcome'] ?? '');
    $device = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($ev['device_id'] ?? 'esp32')), 0, 50);
    if ($device === '') $device = 'esp32';

    // no_object = walay waste sa frame: walay sorting, walay record, walay alert.
    // Backend-level guard - dili mosalig sa device nga dili ni ipa-send.
    if ($outcome === 'no_object' || in_array($label, ['no_object', 'none', 'empty'], true)) {
        return ['recorded' => 'no_object'];
    }

    // Optional image (legacy/device_capture.php or manual upload). Walay image = OK.
    // Basename lang + file must exist kung mo-send man og image field.
    $imgBase = null;
    $rawImg = basename((string)($ev['image'] ?? ''));
    if ($rawImg !== '' && preg_match('/^[A-Za-z0-9._-]{1,100}$/', $rawImg)
        && strpos($rawImg, '..') === false
        && is_file(__DIR__ . '/../uploads/' . $rawImg)) {
        $imgBase = $rawImg;
    }

    $map = ['plastic' => 'Plastic', 'paper' => 'Paper', 'biodegradable' => 'Biodegradable', 'bio' => 'Biodegradable'];
    $recognized = $map[$label] ?? '';
    $model_output = json_encode([
        'device' => $device, 'label' => $label, 'confidence' => $conf,
        'outcome' => $outcome, 'bin' => $ev['bin'] ?? null,
    ]);
    $detId = null;

    // Successfully sorted sa device mismo (verified: recognized + >=80%)
    if ($outcome === 'sorted' && $recognized !== '' && $conf >= CONFIDENCE_THRESHOLD) {
        $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'SORTED_ON_DEVICE',?,?)")
            ->execute([$recognized, $conf, $imgBase, $model_output]);
        return ['recorded' => 'sorted', 'detection_id' => (int)$pdo->lastInsertId()];
    }

    // Low-confidence: tanang recognized label ubos sa 80% - walay sorting, review + alert
    if ($outcome === 'low_confidence' && $recognized !== '') {
        $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'REJECTED_LOW_CONFIDENCE',?,?)")
            ->execute([$recognized, $conf, $imgBase, $model_output]);
        $detId = (int)$pdo->lastInsertId();
        $pdo->prepare("INSERT INTO classification_reviews (detection_log_id, image_path, predicted_waste_type, confidence) VALUES (?,?,?,?)")
            ->execute([$detId, $imgBase, $recognized, $conf]);
        createOpenAlert($pdo, 'low_confidence_classification',
            "Low-confidence classification: predicted {$recognized} at {$conf}%. Physical verification required - the device did not sort this item.",
            null, $detId, 'high');
        return ['recorded' => 'low_confidence', 'detection_id' => $detId];
    }

    // Gi-block sa device kay FULL ang target bin - item git holding sa camera.
    if ($outcome === 'blocked_full') {
        $wt = $recognized !== '' ? $recognized : 'Unidentified';
        $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'BLOCKED_BIN_FULL',?,?)")
            ->execute([$wt, max(0.0, $conf), $imgBase, $model_output]);
        $detId = (int)$pdo->lastInsertId();
        $binLabel = $recognized !== '' ? $recognized : 'target';
        createOpenAlert($pdo, 'sort_blocked_full',
            "Sorting blocked: the {$binLabel} compartment is full. A {$wt} item is being held at the camera - please empty the bin.",
            null, $detId, 'critical');
        return ['recorded' => 'blocked_full', 'detection_id' => $detId];
    }

    // Unclassified / unknown / timeout / invalid - walay servo, physical inspection.
    // Git creates pud og review row para sa admin classification workflow.
    $wt = $recognized !== '' ? $recognized : 'Unidentified';
    $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'UNCLASSIFIED_WASTE',?,?)")
        ->execute([$wt, max(0.0, $conf), $imgBase, $model_output]);
    $detId = (int)$pdo->lastInsertId();
    // predicted_waste_type = recognized label o NULL (walay valid enum para sa unknown)
    $pdo->prepare("INSERT INTO classification_reviews (detection_log_id, image_path, predicted_waste_type, confidence) VALUES (?,?,?,?)")
        ->execute([$detId, $imgBase, $recognized !== '' ? $recognized : null, max(0.0, $conf)]);
    $dup = $pdo->prepare("SELECT id FROM alerts WHERE detection_log_id=? AND alert_type='unclassified_waste' LIMIT 1");
    $dup->execute([$detId]);
    if (!$dup->fetch()) {
        createOpenAlert($pdo, 'unclassified_waste',
            "Unclassified Waste Detected - An unidentified waste item has been detected. Please physically inspect the waste item. (device {$device} reported '{$label}' at {$conf}%)",
            null, $detId, 'high');
    }
    return ['recorded' => 'unclassified', 'detection_id' => $detId];
}

$input = json_decode(file_get_contents('php://input'), true);
$fills = $input['fills'] ?? (isset($input['waste_type']) ? [$input] : null);
$event = isset($input['event']) && is_array($input['event']) ? $input['event'] : null;

// Device liveness: bisan fills-only POST, proof-of-life niining endpoint.
// gitawag ni system_status nga gigamit sa monitoring + device_offline alert.
$devId = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($input['device_id'] ?? ($event['device_id'] ?? ''))), 0, 50);
if ($devId !== '') {
    $pdo->prepare("INSERT INTO system_status (device, ip, info, last_seen) VALUES ('esp32dev', ?, ?, NOW())
                   ON DUPLICATE KEY UPDATE ip = VALUES(ip), info = VALUES(info), last_seen = NOW()")
        ->execute([$_SERVER['REMOTE_ADDR'] ?? '', json_encode(['device_id' => $devId, 'uptime_ms' => $input['uptime_ms'] ?? null])]);
}
if (!$fills && !$event) { http_response_code(400); echo json_encode(['error' => 'No fill data']); exit; }

$eventResult = $event ? recordDeviceEvent($pdo, $event) : null;

$out = [];
foreach (($fills ?: []) as $f) {
    $type = $f['waste_type'] ?? '';
    $dist = isset($f['distance_cm']) ? (float)$f['distance_cm'] : null;
    if (!in_array($type, ['Paper','Plastic','Biodegradable'], true) || $dist === null) continue;

    $row = $pdo->prepare("SELECT * FROM bins WHERE waste_type=?");
    $row->execute([$type]);
    $bin = $row->fetch();
    if (!$bin) continue;

    $height = isset($f['bin_height_cm']) ? (float)$f['bin_height_cm'] : (float)$bin['bin_height_cm'];
    if ($height > 0) $pdo->prepare("UPDATE bins SET bin_height_cm=? WHERE id=?")->execute([$height, $bin['id']]);

    // Parehong formula sa firmware: (BIN_EMPTY_CM - dist) / (BIN_EMPTY_CM - BIN_FULL_CM)
    // Gamit ang device calibration constants - pareho sa serial percent sa ESP32.
    $pct = max(0, min(100, ((BIN_EMPTY_CM - $dist) / (BIN_EMPTY_CM - BIN_FULL_CM)) * 100));
    $status = statusFor($pct);

    $pdo->prepare("UPDATE bins SET fill_percent=?, distance_cm=?, status=? WHERE id=?")
        ->execute([round($pct,2), $dist, $status, $bin['id']]);
    $pdo->prepare("INSERT INTO fill_history (bin_id, fill_percent, distance_cm) VALUES (?,?,?)")
        ->execute([$bin['id'], round($pct,2), $dist]);
    createFillAlert($pdo, (int)$bin['id'], $bin['name'], round($pct, 2));

    $out[] = ['waste_type' => $type, 'fill_percent' => round($pct,2), 'status' => $status];
}
$dssResults = $out ? calculateDssPriorities($pdo, true) : [];
// DSS priority alerts: upsert/dedup per compartment, resolve on downgrade.
// Isolate failures so a alert-sync error dili makaputol sa sensor ingest.
if ($dssResults) {
    try { syncDssAlerts($pdo, $dssResults); }
    catch (Throwable $e) { error_log('syncDssAlerts failed: ' . $e->getMessage()); }
}
echo json_encode(['ok' => true, 'bins' => $out, 'dss_results' => $dssResults, 'event' => $eventResult]);
