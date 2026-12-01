<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Check fill_history table
$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM fill_history");
echo "fill_history count: " . $stmt->fetchColumn() . "\n";

$stmt = $pdo->query("SELECT MIN(recorded_at) as min, MAX(recorded_at) as max FROM fill_history");
$row = $stmt->fetch();
echo "Date range: " . $row['min'] . " to " . $row['max'] . "\n";

// Check detection_logs
$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM detection_logs");
echo "detection_logs count: " . $stmt->fetchColumn() . "\n";

$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM alerts");
echo "alerts count: " . $stmt->fetchColumn() . "\n";

$stmt = $pdo->query("SELECT COUNT(*) as cnt FROM collection_records");
echo "collection_records count: " . $stmt->fetchColumn() . "\n";