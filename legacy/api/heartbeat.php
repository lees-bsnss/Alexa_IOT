<?php
// api/heartbeat.php - ESP32 devices mag-report nga buhi sila (wireless, walay wire)
// POST JSON: { "device": "esp32cam|esp32dev", "ip": "192.168.1.x", "info": "..." }
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
$input = json_decode(file_get_contents('php://input'), true);
$device = trim($input['device'] ?? '');
$ip = trim($input['ip'] ?? '');
$info = trim($input['info'] ?? '');
if (!in_array($device, ['esp32cam', 'esp32dev'], true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid device']);
    exit;
}
$stmt = $pdo->prepare("INSERT INTO system_status (device, ip, info) VALUES (?,?,?) ON DUPLICATE KEY UPDATE ip=VALUES(ip), info=VALUES(info), last_seen=CURRENT_TIMESTAMP");
$stmt->execute([$device, $ip, $info]);
echo json_encode(['ok' => true, 'device' => $device]);
