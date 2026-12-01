<?php
// api/get_command.php - ESP32 Dev Module mag-poll ani: GET api/get_command.php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';

$stmt = $pdo->query("SELECT * FROM system_commands WHERE status='pending' ORDER BY id ASC LIMIT 1");
$cmd = $stmt->fetch();

if (!$cmd) { echo json_encode(['has_command' => false]); exit; }

$pdo->prepare("UPDATE system_commands SET status='processing' WHERE id=?")->execute([$cmd['id']]);

echo json_encode([
    'has_command' => true,
    'id' => (int)$cmd['id'],
    'waste_type' => $cmd['waste_type'],
    'confidence' => (float)$cmd['confidence'],
    'gate_angle' => (int)$cmd['gate_angle']
]);
