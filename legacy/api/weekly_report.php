<?php
// api/weekly_report.php - Generate weekly waste generation PDF report
header('Content-Type: application/pdf');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/SimplePDF.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo "Access denied\n";
    exit;
}

$week = $_GET['week'] ?? date('Y-\\WW'); // Format: YYYY-WW
if (!preg_match('/^\d{4}-\\d{2}$/', $week)) {
    $week = date('Y-\\WW');
}

// Parse week to date range
$year = (int)substr($week, 0, 4);
$weekNum = (int)substr($week, 5, 2);
$weekNum = max(1, min(53, $weekNum));

// Calculate Monday of the given week
$jan1 = new DateTime("$year-01-01");
$dayOfWeek = (int)$jan1->format('N'); // 1=Mon, 7=Sun
$mondayOffset = $dayOfWeek <= 4 ? 1 - $dayOfWeek : 8 - $dayOfWeek;
$weekStart = clone $jan1;
$weekStart->modify("$mondayOffset days");
$weekStart->modify("+" . ($weekNum - 1) . " weeks");
$weekEnd = clone $weekStart;
$weekEnd->modify('+6 days');

$weekStartStr = $weekStart->format('Y-m-d');
$weekEndStr = $weekEnd->format('Y-m-d');

$range = [$weekStartStr . ' 00:00:00', $weekEndStr . ' 23:59:59'];

try {
    // Get classification data for the week
    $classificationStmt = $pdo->prepare('SELECT waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY waste_type');
    $classificationStmt->execute($range);
    $classification = ['Paper' => 0, 'Plastic' => 0, 'Biodegradable' => 0];
    $totalDetections = 0;
    foreach ($classificationStmt->fetchAll() as $row) {
        $classification[$row['waste_type']] = (int)$row['count'];
        $totalDetections += (int)$row['count'];
    }

    // Get daily breakdown
    $dailyStmt = $pdo->prepare('SELECT DATE(created_at) AS day, waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY DATE(created_at), waste_type ORDER BY day');
    $dailyStmt->execute($range);
    $dailyData = $dailyStmt->fetchAll();

    // Get fill trends for the week
    $fillStmt = $pdo->prepare('SELECT DATE(recorded_at) AS day, b.waste_type, MAX(f.fill_percent) AS peak_fill FROM fill_history f JOIN bins b ON b.id=f.bin_id WHERE recorded_at BETWEEN ? AND ? GROUP BY DATE(recorded_at), b.waste_type ORDER BY day');
    $fillStmt->execute($range);
    $fillTrends = $fillStmt->fetchAll();

    // Get DSS priorities
    $dssResults = calculateDssPriorities($pdo);

    // Get alerts for the week
    $alertsStmt = $pdo->prepare('SELECT alert_type, priority, status, COUNT(*) AS count FROM alerts WHERE created_at BETWEEN ? AND ? GROUP BY alert_type, priority, status');
    $alertsStmt->execute($range);
    $alerts = $alertsStmt->fetchAll();

    // Create PDF
    $pdf = new SimplePDF();
    
    // Title page
    $pdf->setFont('Helvetica', 'B', 24);
    $pdf->setTextColor(0, 63, 56);
    $pdf->ln(40);
    $pdf->cell(190, 15, 'ECOBIN CSUCC', 0, 1, 'C');
    $pdf->setFont('Helvetica', '', 16);
    $pdf->cell(190, 10, 'Weekly Waste Generation Report', 0, 1, 'C');
    $pdf->ln(10);
    $pdf->setFont('Helvetica', '', 12);
    $pdf->setTextColor(0, 0, 0);
    $pdf->cell(190, 8, "Week: {$week} ({$weekStartStr} to {$weekEndStr})", 0, 1, 'C');
    $pdf->cell(190, 8, "Report Generated: " . date('Y-m-d H:i:s'), 0, 1, 'C');
    
    $pdf->addPage();

    // Summary Section
    $pdf->header('Weekly Summary');
    $pdf->setFont('Helvetica', '', 11);
    $pdf->cell(190, 8, "Total Detections: {$totalDetections}", 0, 1);
    $pdf->ln(3);

    // Waste Category Breakdown
    $pdf->setFont('Helvetica', 'B', 12);
    $pdf->setTextColor(0, 63, 56);
    $pdf->cell(190, 8, 'Waste Classification Breakdown', 0, 1);
    $pdf->ln(2);
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(60, 7, 'Category', 1, 0, 'C', true);
    $pdf->cell(40, 7, 'Count', 1, 0, 'C', true);
    $pdf->cell(40, 7, 'Percentage', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 9);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach (['Paper', 'Plastic', 'Biodegradable'] as $cat) {
        $count = $classification[$cat] ?? 0;
        $pct = $totalDetections > 0 ? round(($count / $totalDetections) * 100, 1) : 0;
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(60, 6, $cat, 1, 0, 'L', $fill);
        $pdf->cell(40, 6, (string)$count, 1, 0, 'C', $fill);
        $pdf->cell(40, 6, $pct . '%', 1, 0, 'C', $fill);
        $pdf->ln();
        $fill = !$fill;
    }
    $pdf->ln(5);

    // Daily Waste Generation
    $pdf->setFont('Helvetica', 'B', 12);
    $pdf->setTextColor(0, 63, 56);
    $pdf->cell(190, 8, 'Daily Waste Generation Summary', 0, 1);
    $pdf->ln(2);
    
    // Group daily data by day
    $dailySummary = [];
    foreach ($dailyData as $row) {
        $day = $row['day'];
        if (!isset($dailySummary[$day])) {
            $dailySummary[$day] = ['Paper' => 0, 'Plastic' => 0, 'Biodegradable' => 0, 'Total' => 0];
        }
        $dailySummary[$day][$row['waste_type']] = (int)$row['count'];
        $dailySummary[$day]['Total'] += (int)$row['count'];
    }

    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(30, 7, 'Date', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Paper', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Plastic', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Biodegradable', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Total', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 9);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($dailySummary as $day => $counts) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(30, 6, $day, 1, 0, 'C', $fill);
        $pdf->cell(30, 6, (string)$counts['Paper'], 1, 0, 'C', $fill);
        $pdf->cell(30, 6, (string)$counts['Plastic'], 1, 0, 'C', $fill);
        $pdf->cell(30, 6, (string)$counts['Biodegradable'], 1, 0, 'C', $fill);
        $pdf->cell(30, 6, (string)$counts['Total'], 1, 0, 'C', $fill);
        $pdf->ln();
        $fill = !$fill;
    }
    $pdf->ln(5);

    // Fill Level Trends
    $pdf->header('Fill Level Trends (Peak Recorded Fill by Day)');
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(30, 7, 'Date', 1, 0, 'C', true);
    $pdf->cell(40, 7, 'Waste Stream', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Peak Fill (%)', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 8);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($fillTrends as $trend) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(30, 6, $trend['day'], 1, 0, 'C', $fill);
        $pdf->cell(40, 6, $trend['waste_type'], 1, 0, 'L', $fill);
        $pdf->cell(30, 6, number_format($trend['peak_fill'], 1) . '%', 1, 0, 'C', $fill);
        $pdf->ln();
        $fill = !$fill;
    }
    $pdf->ln(5);

    // DSS Collection Priorities
    $pdf->header('DSS Collection Priorities');
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(20, 7, 'Rank', 1, 0, 'C', true);
    $pdf->cell(50, 7, 'Waste Type', 1, 0, 'C', true);
    $pdf->cell(25, 7, 'Fill Level', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Trend Score', 1, 0, 'C', true);
    $pdf->cell(25, 7, 'Priority Score', 1, 0, 'C', true);
    $pdf->cell(40, 7, 'Recommendation', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 8);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($dssResults as $dss) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $priorityClass = $dss['priority_score'] >= 80 ? 'Collect Immediately' : ($dss['priority_score'] >= 60 ? 'High Priority' : ($dss['priority_score'] >= 40 ? 'Moderate Priority' : 'Low Priority'));
        $pdf->cell(20, 6, (string)$dss['rank'], 1, 0, 'C', $fill);
        $pdf->cell(50, 6, $dss['waste_type'], 1, 0, 'L', $fill);
        $pdf->cell(25, 6, $dss['current_fill_level'] . '%', 1, 0, 'C', $fill);
        $pdf->cell(30, 6, number_format($dss['historical_trend_score'], 1) . '%', 1, 0, 'C', $fill);
        $pdf->cell(25, 6, number_format($dss['priority_score'], 1) . '%', 1, 0, 'C', $fill);
        $pdf->cell(40, 6, $priorityClass, 1, 0, 'L', $fill);
        $pdf->ln();
        $fill = !$fill;
    }
    $pdf->ln(5);

    // Alerts Summary
    $pdf->header('Alerts Summary');
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(50, 7, 'Alert Type', 1, 0, 'C', true);
    $pdf->cell(25, 7, 'Priority', 1, 0, 'C', true);
    $pdf->cell(25, 7, 'Status', 1, 0, 'C', true);
    $pdf->cell(30, 7, 'Count', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 8);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($alerts as $alert) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(50, 6, $alert['alert_type'], 1, 0, 'L', $fill);
        $pdf->cell(25, 6, strtoupper($alert['priority']), 1, 0, 'C', $fill);
        $pdf->cell(25, 6, ucfirst($alert['status']), 1, 0, 'C', $fill);
        $pdf->cell(30, 6, (string)$alert['count'], 1, 0, 'C', $fill);
        $pdf->ln();
        $fill = !$fill;
    }

    // Output PDF
    $filename = "weekly_waste_report_{$week}.pdf";
    header("Content-Disposition: attachment; filename=\"{$filename}\"");
    header('Content-Type: application/pdf');
    echo $pdf->output('D');

} catch (Exception $e) {
    http_response_code(500);
    echo "Error generating report: " . $e->getMessage();
}