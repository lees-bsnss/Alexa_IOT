<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/../lib/DssService.php';
$user = requireAuthenticatedUser();

// Allow maintenance role to access monitoring data
// Only block if role is not admin, operator, or maintenance
if (!in_array($user['role'], ['admin', 'operator', 'maintenance'])) {
    http_response_code(403);
    echo json_encode(['error' => 'Access denied']);
    exit;
}

$bins = $pdo->query('SELECT id, name, waste_type, fill_percent, distance_cm, status, updated_at FROM bins ORDER BY id')->fetchAll();
$history = $pdo->query('SELECT f.bin_id, f.fill_percent, f.distance_cm, f.recorded_at, b.waste_type FROM fill_history f JOIN bins b ON b.id=f.bin_id ORDER BY f.recorded_at DESC LIMIT 90')->fetchAll();
$devices = $pdo->query('SELECT device, ip, info, last_seen, TIMESTAMPDIFF(SECOND,last_seen,NOW()) AS seconds_since_update FROM system_status ORDER BY device')->fetchAll();
$latestDetection = $pdo->query(
    'SELECT id, waste_type, confidence, action_taken, gate_angle, created_at
     FROM detection_logs
     ORDER BY id DESC
     LIMIT 1'
)->fetch();

// Get the latest ESP32 sensor readings
$esp32Readings = $pdo->query("
    SELECT id, device_id, temperature, humidity, pressure, rssi, created_at
    FROM esp32_data
    ORDER BY created_at DESC
    LIMIT 20
")->fetchAll();

echo json_encode([
    'esp32_readings' => $esp32Readings,
    'bins' => $bins,
    'dss' => calculateDssPriorities($pdo),
    'recent_readings' => $history,
    'devices' => $devices,
    'latest_detection' => $latestDetection
]);