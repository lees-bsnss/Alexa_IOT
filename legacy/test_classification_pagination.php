<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Test classification records API with pagination
$page = 1;
$limit = 20;
$offset = ($page - 1) * $limit;

$where = '';
$params = [];

// Get total count
$countSql = 'SELECT COUNT(*) FROM detection_logs d LEFT JOIN classification_reviews r ON r.detection_log_id=d.id' . ($where ? ' WHERE ' . $where : '');
$countStmt = $pdo->prepare($countSql);
$countStmt->execute($params);
$total = (int)$countStmt->fetchColumn();

echo "Total records: $total\n";
echo "Total pages (limit 20): " . ceil($total / 20) . "\n";

// Get records with pagination
$sql = 'SELECT d.id, d.waste_type, d.confidence, d.action_taken, d.gate_angle, d.created_at, r.id AS review_id, r.status AS review_status, r.image_path, r.resolution_note FROM detection_logs d LEFT JOIN classification_reviews r ON r.detection_log_id=d.id' . ($where ? ' WHERE ' . $where : '') . ' ORDER BY d.id DESC LIMIT ? OFFSET ?';
$stmt = $pdo->prepare($sql);
$stmt->bindValue(1, $limit, PDO::PARAM_INT);
$stmt->bindValue(2, $offset, PDO::PARAM_INT);
$stmt->execute();

$rows = $stmt->fetchAll();
echo "Page 1 records: " . count($rows) . "\n";
if (count($rows) > 0) {
    $r = $rows[0];
    echo "First record: ID={$r['id']}, Type={$r['waste_type']}, Confidence={$r['confidence']}, Action={$r['action_taken']}\n";
}