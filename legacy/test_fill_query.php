<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Test fill history query directly
$from = '2024-01-01';
$to = '2024-12-31';
$range = [$from . ' 00:00:00', $to . ' 23:59:59'];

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
$stmt->execute($range);

$count = 0;
while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
    $count++;
    if ($count <= 5) {
        echo "Row $count: " . json_encode($row) . "\n";
    }
}
echo "Total rows: $count\n";