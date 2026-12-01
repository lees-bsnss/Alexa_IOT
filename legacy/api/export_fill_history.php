<?php
// api/export_fill_history.php - Export fill-level history to CSV (Excel compatible)
header('Content-Type: text/csv; charset=UTF-8');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo "Access denied\n";
    exit;
}

$from = $_GET['from'] ?? date('Y-m-d', strtotime('-30 days'));
$to = $_GET['to'] ?? date('Y-m-d');
$range = [$from . ' 00:00:00', $to . ' 23:59:59'];

// Set headers for CSV download
$filename = "fill_level_history_{$from}_to_{$to}.csv";
header("Content-Disposition: attachment; filename=\"{$filename}\"");
header("Cache-Control: no-cache, must-revalidate");
header("Expires: Sat, 26 Jul 1997 05:00:00 GMT");

// Open output stream
$output = fopen('php://output', 'w');

// Add BOM for UTF-8 Excel compatibility
fprintf($output, chr(0xEF).chr(0xBB).chr(0xBF));

// CSV Headers
fputcsv($output, [
    'Recording Date',
    'Recording Time',
    'Waste Compartment',
    'Sensor Distance (cm)',
    'Fill Level (%)',
    'Compartment Status'
]);

// Query fill history with bin info
$stmt = $pdo->prepare('
    SELECT 
        f.recorded_at,
        b.waste_type,
        f.distance_cm,
        f.fill_percent,
        b.status
    FROM fill_history f
    JOIN bins b ON b.id = f.bin_id
    WHERE f.recorded_at BETWEEN ? AND ?
    ORDER BY f.recorded_at DESC
');
$stmt->execute([$range[0], $range[1]]);

$rowCount = 0;
while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
    $dateTime = new DateTime($row['recorded_at']);
    fputcsv($output, [
        $dateTime->format('Y-m-d'),
        $dateTime->format('H:i:s'),
        $row['waste_type'],
        $row['distance_cm'] ?? 'N/A',
        $row['fill_percent'] . '%',
        $row['status']
    ]);
    $rowCount++;
}

if ($rowCount === 0) {
    fputcsv($output, ['No fill history records found for the selected date range.']);
}

fclose($output);
exit;