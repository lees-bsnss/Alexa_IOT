<?php
// api/get_status.php - Dashboard mag-poll ani kada 2s para sa fill bars + history + devices
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/DssService.php';
require_once __DIR__ . '/../lib/Auth.php';

$user = requireAuthenticatedUser();
if ($user['role'] === 'maintenance') {
  http_response_code(403);
  echo json_encode(['error' => 'Admin access required']);
  exit;
}

$bins = $pdo->query("SELECT id, name, waste_type, fill_percent, distance_cm, status, updated_at FROM bins ORDER BY id")->fetchAll();
$recent = $pdo->query("SELECT waste_type, confidence, action_taken, gate_angle, created_at FROM detection_logs ORDER BY id DESC LIMIT 10")->fetchAll();
$pending = $pdo->query("SELECT COUNT(*) c FROM system_commands WHERE status IN ('pending','processing')")->fetch()['c'];
$alertCount = 0;
try {
  $alertCount = (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE status IN ('open','acknowledged')")->fetchColumn();
} catch (Exception $e) { /* alerts table wala pa */ }
$alerts = [];
$reviews = [];
try {
  $alerts = $pdo->query("SELECT id, alert_type, description, priority, bin_id, created_at FROM alerts WHERE status IN ('open','acknowledged') ORDER BY FIELD(priority,'critical','high','medium','low'), created_at DESC LIMIT 10")->fetchAll();
  $reviews = $pdo->query("SELECT r.id, r.image_path, r.predicted_waste_type, r.confidence, r.created_at FROM classification_reviews r WHERE r.status='needs_manual_inspection' ORDER BY r.created_at ASC LIMIT 10")->fetchAll();
} catch (Exception $e) { /* supplemental migration has not been imported yet */ }

$devices = [];
try {
  $rows = $pdo->query("SELECT device, ip, info, TIMESTAMPDIFF(SECOND, last_seen, NOW()) AS secs_ago FROM system_status")->fetchAll();
  foreach ($rows as $row) $devices[$row['device']] = $row;
} catch (Exception $e) { /* table wala pa na-import, okay ra */ }

echo json_encode(['bins' => $bins, 'recent_detections' => $recent, 'queue' => (int)$pending, 'devices' => $devices, 'dss_results' => calculateDssPriorities($pdo), 'alerts' => $alerts, 'alert_count' => $alertCount, 'manual_reviews' => $reviews]);
