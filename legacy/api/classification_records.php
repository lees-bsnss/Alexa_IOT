<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
$user = requireAuthenticatedUser();

// Allow maintenance role to access classification records
// Only block if role is not admin, operator, or maintenance
if (!in_array($user['role'], ['admin'])) {
    http_response_code(403);
    echo json_encode(['error' => 'Access denied']);
    exit;
}

$where = []; $params = [];
if (($type = $_GET['waste_type'] ?? '') !== '') { $where[] = 'd.waste_type = ?'; $params[] = $type; }
if (($from = $_GET['from'] ?? '') !== '') { $where[] = 'd.created_at >= ?'; $params[] = $from . ' 00:00:00'; }
if (($to = $_GET['to'] ?? '') !== '') { $where[] = 'd.created_at <= ?'; $params[] = $to . ' 23:59:59'; }
if (($status = $_GET['status'] ?? '') === 'manual') $where[] = "r.status='needs_manual_inspection'";
elseif ($status === 'successful') $where[] = "d.action_taken IN ('QUEUED_FOR_SORTING','MANUALLY_CONFIRMED_FOR_SORTING','MANUALLY_RECLASSIFIED_FOR_SORTING','MANUALLY_APPROVED_FOR_SORTING','SORTED_ON_DEVICE')";

// Pagination parameters
$page = max(1, (int)($_GET['page'] ?? 1));
$limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
$offset = ($page - 1) * $limit;

// Get total count
$countSql = 'SELECT COUNT(*) FROM detection_logs d LEFT JOIN classification_reviews r ON r.detection_log_id=d.id' . ($where ? ' WHERE ' . implode(' AND ', $where) : '');
$countStmt = $pdo->prepare($countSql);
$countStmt->execute($params);
$total = (int)$countStmt->fetchColumn();

// Get records with pagination
$sql = 'SELECT d.id, d.waste_type, d.confidence, d.action_taken, d.gate_angle, d.created_at, r.id AS review_id, r.status AS review_status, r.image_path, r.resolution_note FROM detection_logs d LEFT JOIN classification_reviews r ON r.detection_log_id=d.id' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY d.id DESC LIMIT ? OFFSET ?';
$stmt = $pdo->prepare($sql);
$stmt->bindValue(count($params) + 1, $limit, PDO::PARAM_INT);
$stmt->bindValue(count($params) + 2, $offset, PDO::PARAM_INT);
foreach ($params as $i => $param) {
    $stmt->bindValue($i + 1, $param);
}
$stmt->execute();

echo json_encode([
    'records' => $stmt->fetchAll(),
    'pagination' => [
        'page' => $page,
        'limit' => $limit,
        'total' => $total,
        'total_pages' => (int)ceil($total / $limit)
    ]
]);
