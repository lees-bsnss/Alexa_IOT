<?php
// api/monthly_report.php - Generate monthly waste generation PDF report
header('Content-Type: application/pdf');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/SimplePDF.php';
require_once __DIR__ . '/../lib/DssService.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo "Access denied\n";
    exit;
}

$month = $_GET['month'] ?? date('Y-m'); // Format: YYYY-MM
if (!preg_match('/^\d{4}-\d{2}$/', $month)) {
    $month = date('Y-m');
}

list($year, $monthNum) = explode('-', $month);
$year = (int)$year;
$monthNum = max(1, min(12, (int)$monthNum));

// Calculate date range for the month
$monthStart = new DateTime("$year-$monthNum-01");
$monthEnd = clone $monthStart;
$monthEnd->modify('last day of this month');
$monthEnd->setTime(23, 59, 59);
$monthStart->setTime(0, 0, 0);

$monthStartStr = $monthStart->format('Y-m-d');
$monthEndStr = $monthEnd->format('Y-m-d');

$range = [$monthStartStr . ' 00:00:00', $monthEndStr . ' 23:59:59'];

try {
    // Get classification data for the month
    $classificationStmt = $pdo->prepare('SELECT waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY waste_type');
    $classificationStmt->execute($range);
    $classification = ['Paper' => 0, 'Plastic' => 0, 'Biodegradable' => 0];
    $totalDetections = 0;
    foreach ($classificationStmt->fetchAll() as $row) {
        $classification[$row['waste_type']] = (int)$row['count'];
        $totalDetections += (int)$row['count'];
    }

    // Get weekly breakdown for the month
    $weeklyStmt = $pdo->prepare('SELECT YEARWEEK(created_at, 1) AS week_num, waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY YEARWEEK(created_at, 1), waste_type ORDER BY week_num');
    $weeklyStmt->execute($range);
    $weeklyData = $weeklyStmt->fetchAll();

    // Get daily breakdown for the month
    $dailyStmt = $pdo->prepare('SELECT DATE(created_at) AS day, waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY DATE(created_at), waste_type ORDER BY day');
    $dailyStmt->execute($range);
    $dailyData = $dailyStmt->fetchAll();

    // Get fill history summary for the month
    $fillStmt = $pdo->prepare('SELECT b.waste_type, AVG(f.fill_percent) AS avg_fill, MAX(f.fill_percent) AS max_fill, MIN(f.fill_percent) AS min_fill FROM fill_history f JOIN bins b ON b.id=f.bin_id WHERE recorded_at BETWEEN ? AND ? GROUP BY b.waste_type');
    $fillStmt->execute($range);
    $fillSummary = $fillStmt->fetchAll();

    // Get DSS priorities
    $dssResults = calculateDssPriorities($pdo);

    // Get alerts for the month
    $alertsStmt = $pdo->prepare('SELECT alert_type, priority, status, COUNT(*) AS count FROM alerts WHERE created_at BETWEEN ? AND ? GROUP BY alert_type, priority, status');
    $alertsStmt->execute($range);
    $alerts = $alertsStmt->fetchAll();

    // Get collection records for the month
    $collectionStmt = $pdo->prepare('SELECT b.waste_type, COUNT(*) AS count FROM collection_records cr JOIN bins b ON b.id=cr.bin_id WHERE cr.collected_at BETWEEN ? AND ? AND cr.collection_status="completed" GROUP BY b.waste_type');
    $collectionStmt->execute($range);
    $collections = $collectionStmt->fetchAll();

    // Create PDF
    $pdf = new SimplePDF();
    
    // Title page
    $pdf->setFont('Helvetica', 'B', 24);
    $pdf->setTextColor(0, 63, 56);
    $pdf->ln(40);
    $pdf->cell(190, 15, 'ECOBIN CSUCC', 0, 1, 'C');
    $pdf->setFont('Helvetica', '', 16);
    $pdf->cell(190, 10, 'Monthly Waste Generation Report', 0, 1, 'C');
    $pdf->ln(10);
    $pdf->setFont('Helvetica', '', 12);
    $pdf->setTextColor(0, 0, 0);
    $pdf->cell(190, 8, "Month: " . $monthStart->format('F Y'), 0, 1, 'C');
    $pdf->cell(190, 8, "Report Generated: " . date('Y-m-d H:i:s'), 0, 1, 'C');
    
    $pdf->addPage();

    // Summary Section
    $pdf->header('Monthly Summary');
    $pdf->setFont('Helvetica', '', 11);
    $pdf->cell(190, 8, "Total Detections: {$totalDetections}", 0, 1);
    $pdf->cell(190, 8, "Period: {$monthStartStr} to {$monthEndStr}", 0, 1);
    $pdf->ln(3);

    // Waste Category Breakdown
    $pdf->setFont('Helvetica', 'B', 12);
    $pdf->setTextColor(0, 63, 56);
    $pdf->cell(190, 8, 'Monthly Waste Category Breakdown', 0, 1);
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

    // Weekly Waste Generation Trends
    $pdf->header('Weekly Waste Generation Trends');
    
    // Group weekly data
    $weeklySummary = [];
    foreach ($weeklyData as $row) {
        $week = $row['week_num'];
        if (!isset($weeklySummary[$week])) {
            $weeklySummary[$week] = ['Paper' => 0, 'Plastic' => 0, 'Biodegradable' => 0, 'Total' => 0];
        }
        $weeklySummary[$week][$row['waste_type']] = (int)$row['count'];
        $weeklySummary[$week]['Total'] += (int)$row['count'];
    }

    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(35, 7, 'Week', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Paper', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Plastic', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Biodegradable', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Total', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 8);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($weeklySummary as $week => $counts) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(35, 6, "Week {$week}", 1, 0, 'C', $fill);
        $pdf->cell(35, 6, (string)$counts['Paper'], 1, 0, 'C', $fill);
        $pdf->cell(35, 6, (string)$counts['Plastic'], 1, 0, 'C', $fill);
        $pdf->cell(35, 6, (string)$counts['Biodegradable'], 1, 0, 'C', $fill);
        $pdf->cell(35, 6, (string)$counts['Total'], 1, 0, 'C', $fill);
        $pdf->ln();
        $fill = !$fill;
    }
    $pdf->ln(5);

    // Historical Compartment Fill-Level Summary
    $pdf->header('Historical Compartment Fill-Level Summary');
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(40, 7, 'Waste Type', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Avg Fill (%)', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Max Fill (%)', 1, 0, 'C', true);
    $pdf->cell(35, 7, 'Min Fill (%)', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 8);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($fillSummary as $row) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(40, 6, $row['waste_type'], 1, 0, 'L', $fill);
        $pdf->cell(35, 6, number_format($row['avg_fill'], 1) . '%', 1, 0, 'C', $fill);
        $pdf->cell(35, 6, number_format($row['max_fill'], 1) . '%', 1, 0, 'C', $fill);
        $pdf->cell(35, 6, number_format($row['min_fill'], 1) . '%', 1, 0, 'C', $fill);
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

    // Collection Records
    $pdf->header('Completed Collections This Month');
    
    $pdf->setFont('Helvetica', 'B', 9);
    $pdf->setFillColor(0, 63, 56);
    $pdf->setTextColor(255, 255, 255);
    $pdf->cell(60, 7, 'Waste Type', 1, 0, 'C', true);
    $pdf->cell(40, 7, 'Collections', 1, 0, 'C', true);
    $pdf->ln();
    
    $pdf->setFont('Helvetica', '', 9);
    $pdf->setTextColor(0, 0, 0);
    $fill = false;
    foreach ($collections as $row) {
        if ($fill) $pdf->setFillColor(240, 248, 245); else $pdf->setFillColor(255, 255, 255);
        $pdf->cell(60, 6, $row['waste_type'], 1, 0, 'L', $fill);
        $pdf->cell(40, 6, (string)$row['count'], 1, 0, 'C', $fill);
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
    $filename = "monthly_waste_report_{$month}.pdf";
    header("Content-Disposition: attachment; filename=\"{$filename}\"");
    header('Content-Type: application/pdf');
    echo $pdf->output('D');

} catch (Exception $e) {
    http_response_code(500);
    echo "Error generating report: " . $e->getMessage();
}