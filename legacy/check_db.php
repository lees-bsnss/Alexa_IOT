<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
$stmt = $pdo->query('SELECT COUNT(*) as cnt FROM users');
echo 'Users: ' . $stmt->fetchColumn() . PHP_EOL;
$stmt = $pdo->query('SELECT COUNT(*) as cnt FROM classification_reviews');
echo 'Classification reviews: ' . $stmt->fetchColumn() . PHP_EOL;
$stmt = $pdo->query('SELECT COUNT(*) as cnt FROM detection_logs');
echo 'Detection logs: ' . $stmt->fetchColumn() . PHP_EOL;
$stmt = $pdo->query('SELECT COUNT(*) as cnt FROM alerts');
echo 'Alerts: ' . $stmt->fetchColumn() . PHP_EOL;
$stmt = $pdo->query('SELECT COUNT(*) as cnt FROM fill_history');
echo 'Fill history: ' . $stmt->fetchColumn() . PHP_EOL;