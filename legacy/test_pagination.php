<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Test GET with pagination
$stmt = $pdo->prepare("
    SELECT r.*, d.waste_type, d.action_taken, d.created_at AS classified_at 
    FROM classification_reviews r 
    JOIN detection_logs d ON d.id=r.detection_log_id 
    WHERE r.status='needs_manual_inspection' 
    ORDER BY r.created_at ASC
    LIMIT ? OFFSET ?
");
$stmt->bindValue(1, 20, PDO::PARAM_INT);
$stmt->bindValue(2, 0, PDO::PARAM_INT);
$stmt->execute();
$rows = $stmt->fetchAll();

echo "Found " . count($rows) . " reviews on page 1\n";
if (count($rows) > 0) {
    $r = $rows[0];
    echo "First review: ID={$r['id']}, Type={$r['predicted_waste_type']}, Confidence={$r['confidence']}, Status={$r['status']}\n";
}

// Test total count
$countStmt = $pdo->query("SELECT COUNT(*) FROM classification_reviews WHERE status='needs_manual_inspection'");
$total = (int)$countStmt->fetchColumn();
echo "Total pending reviews: $total\n";
echo "Total pages (20 per page): " . ceil($total / 20) . "\n";