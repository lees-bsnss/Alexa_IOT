<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Test GET endpoint
$stmt = $pdo->query("SELECT r.*, d.waste_type, d.action_taken, d.created_at AS classified_at FROM classification_reviews r JOIN detection_logs d ON d.id=r.detection_log_id WHERE r.status='needs_manual_inspection' ORDER BY r.created_at ASC");
$rows = $stmt->fetchAll();
echo "GET test - Found " . count($rows) . " pending reviews\n";
foreach ($rows as $row) {
    echo "  ID: {$row['id']}, Type: {$row['predicted_waste_type']}, Confidence: {$row['confidence']}, Status: {$row['status']}\n";
}