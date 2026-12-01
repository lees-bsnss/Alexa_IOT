<?php
// api/ack_command.php - ESP32 mo-report human sa servo+conveyor cycle: POST { "id": 1 }
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
$input = json_decode(file_get_contents('php://input'), true);
$id = (int)($input['id'] ?? 0);
if ($id <= 0) { http_response_code(400); echo json_encode(['error' => 'Missing id']); exit; }
$pdo->prepare("UPDATE system_commands SET status='done' WHERE id=?")->execute([$id]);
echo json_encode(['ok' => true]);
