<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Test manual_reviews.php API with pagination
$page = 1;
$limit = 20;
$offset = ($page - 1) * $limit;

$where = '';
$params = [];

// Get total count
$countSql = 'SELECT COUNT(*) FROM classification_reviews WHERE status="needs_manual_inspection"';
$countStmt = $pdo->query($countSql);
$total = (int)$countStmt->fetchColumn();

echo "Total pending reviews: $total\n";
echo "Total pages (limit 20): " . ceil($total / 20) . "\n";

// Get records with pagination
$sql = 'SELECT r.*, d.waste_type, d.action_taken, d.created_at AS classified_at 
        FROM classification_reviews r 
        JOIN detection_logs d ON d.id=r.detection_log_id 
        WHERE r.status="needs_manual_inspection" 
        ORDER BY r.created_at ASC
        LIMIT ? OFFSET ?';
$stmt = $pdo->prepare($sql);
$stmt->bindValue(1, $limit, PDO::PARAM_INT);
$stmt->bindValue(2, $offset, PDO::PARAM_INT);
$stmt->execute();

$rows = $stmt->fetchAll();
echo "Page 1 records: " . count($rows) . "\n";
if (count($rows) > 0) {
    $r = $rows[0];
    echo "First review: ID={$r['id']}, Type={$r['predicted_waste_type']}, Confidence={$r['confidence']}, Status={$r['status']}\n";
}