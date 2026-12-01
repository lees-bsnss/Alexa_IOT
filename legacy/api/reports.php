<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/../lib/DssService.php';
$user = requireAuthenticatedUser();

// Allow maintenance role to access reports
// Only block if role is not admin, operator, or maintenance
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo json_encode(['error' => 'Access denied']);
    exit;
}

$from = $_GET['from'] ?? date('Y-m-d', strtotime('-30 days'));
$to = $_GET['to'] ?? date('Y-m-d');
$range = [$from . ' 00:00:00', $to . ' 23:59:59'];
$classification = $pdo->prepare('SELECT waste_type, COUNT(*) AS count FROM detection_logs WHERE created_at BETWEEN ? AND ? GROUP BY waste_type'); $classification->execute($range);
$daily = $pdo->prepare('SELECT DATE(recorded_at) AS day, b.waste_type, MAX(f.fill_percent) AS peak_fill FROM fill_history f JOIN bins b ON b.id=f.bin_id WHERE recorded_at BETWEEN ? AND ? GROUP BY DATE(recorded_at), b.waste_type ORDER BY day'); $daily->execute($range);
$alerts = $pdo->prepare('SELECT alert_type, priority, status, COUNT(*) AS count FROM alerts WHERE created_at BETWEEN ? AND ? GROUP BY alert_type, priority, status'); $alerts->execute($range);
$summary = ['Paper'=>0,'Plastic'=>0,'Biodegradable'=>0]; foreach ($classification->fetchAll() as $row) $summary[$row['waste_type']] = (int)$row['count'];
echo json_encode(['from' => $from, 'to' => $to, 'classification_summary' => $summary, 'fill_trends' => $daily->fetchAll(), 'alert_summary' => $alerts->fetchAll(), 'dss' => calculateDssPriorities($pdo)]);
