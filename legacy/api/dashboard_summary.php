<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/../lib/DssService.php';
$user = requireAuthenticatedUser();

// Block maintenance role from accessing admin dashboard data
if ($user['role'] === 'maintenance') {
    http_response_code(403);
    echo json_encode(['error' => 'Admin access required']);
    exit;
}

$counts = ['total' => 0, 'Paper' => 0, 'Plastic' => 0, 'Biodegradable' => 0, 'successful' => 0, 'manual_inspection' => 0];
foreach ($pdo->query('SELECT waste_type, COUNT(*) AS count FROM detection_logs GROUP BY waste_type')->fetchAll() as $row) {
    $counts['total'] += (int)$row['count'];
    if (array_key_exists($row['waste_type'], $counts)) $counts[$row['waste_type']] = (int)$row['count'];
}
$counts['successful'] = (int)$pdo->query("SELECT COUNT(*) FROM detection_logs WHERE action_taken IN ('QUEUED_FOR_SORTING','MANUALLY_APPROVED_FOR_SORTING','SORTED_ON_DEVICE')")->fetchColumn();
$counts['manual_inspection'] = (int)$pdo->query("SELECT COUNT(*) FROM classification_reviews WHERE status='needs_manual_inspection'")->fetchColumn();
$bins = $pdo->query('SELECT id, name, waste_type, fill_percent, distance_cm, status, updated_at FROM bins ORDER BY id')->fetchAll();
$alerts = $pdo->query("SELECT a.id, a.alert_type, a.description, a.priority, a.status, a.created_at, b.name AS bin_name FROM alerts a LEFT JOIN bins b ON b.id=a.bin_id WHERE a.status <> 'resolved' ORDER BY FIELD(a.priority,'critical','high','medium','low'), a.created_at DESC LIMIT 8")->fetchAll();
$activities = $pdo->query('SELECT m.activity_type, m.description, m.created_at, u.username FROM maintenance_logs m LEFT JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 8')->fetchAll();
$recent = $pdo->query('SELECT id, waste_type, confidence, action_taken, gate_angle, created_at FROM detection_logs ORDER BY id DESC LIMIT 8')->fetchAll();
echo json_encode(['user' => $user, 'summary' => $counts, 'bins' => $bins, 'dss' => calculateDssPriorities($pdo), 'alerts' => $alerts, 'activities' => $activities, 'recent_classifications' => $recent]);
