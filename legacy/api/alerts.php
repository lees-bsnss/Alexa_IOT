<?php
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/AlertService.php';

if (!isset($_SESSION['logged_in']) || $_SESSION['logged_in'] !== true) {
    http_response_code(401); echo json_encode(['error' => 'Authentication required']); exit;
}
$role = $_SESSION['role'] ?? '';
$userId = (int)$_SESSION['user_id'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // Device-offline monitoring: ang ESP32 mo-post sa update_fill.php (fills
    // o event); >300s walay post = offline. Gi-dedup sa createOpenAlert, ug
    // auto-resolve inigkabalik na sa linya.
    try {
        $dev = $pdo->query("SELECT TIMESTAMPDIFF(SECOND,last_seen,NOW()) AS s FROM system_status WHERE device='esp32dev'")->fetch();
        if (!$dev || (int)$dev['s'] > 300) {
            createOpenAlert($pdo, 'device_offline',
                'ESP32 sorting controller is offline - no heartbeat or sensor data received in over 5 minutes. Please check the device power and Wi-Fi connection.',
                null, null, 'high');
        } else {
            $pdo->exec("UPDATE alerts SET status='resolved', resolved_at=NOW(), resolution_note='Device is back online.' WHERE alert_type='device_offline' AND status IN ('open','acknowledged')");
        }
    } catch (Throwable $e) { error_log('device offline sync failed: ' . $e->getMessage()); }

    $activeStatuses = "('open','acknowledged','admin_classified')";
    $stats = [
        'active' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE status IN $activeStatuses")->fetchColumn(),
        'unclassified' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type = 'unclassified_waste' AND status IN ('open','acknowledged')")->fetchColumn(),
        'low_confidence' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type = 'low_confidence_classification' AND status IN ('open','acknowledged')")->fetchColumn(),
        'dss' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type = 'dss_priority' AND status IN $activeStatuses")->fetchColumn(),
        'capacity' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type IN ('bin_full','bin_near_full') AND status IN $activeStatuses")->fetchColumn(),
        'device_offline' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type = 'device_offline' AND status IN $activeStatuses")->fetchColumn(),
        'resolved' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE status = 'resolved'")->fetchColumn(),
    ];

    $select = "SELECT a.id, a.alert_type, a.description, a.priority, a.status, a.created_at,
            a.acknowledged_at, a.resolved_at, a.resolution_note, a.detection_log_id,
            b.name AS bin_name, b.waste_type AS bin_waste_type,
            au.username AS acknowledged_by_name, ru.username AS resolved_by_name,
            COALESCE(
                CASE WHEN cr.image_path IS NULL OR cr.image_path = '' THEN NULL
                     WHEN cr.image_path LIKE '%/%' THEN cr.image_path
                     ELSE CONCAT('uploads/', cr.image_path) END,
                CASE WHEN dl.image_path IS NULL OR dl.image_path = '' THEN NULL
                     WHEN dl.image_path LIKE '%/%' THEN dl.image_path
                     ELSE CONCAT('uploads/', dl.image_path) END
            ) AS detection_image,
            dl.waste_type AS detection_waste_type,
            dl.confidence AS detection_confidence, dl.created_at AS detection_at,
            cr.id AS review_id, cr.status AS review_status,
            cr.corrected_waste_type AS admin_waste_type, cr.physical_status AS physical_status,
            cr.reviewed_at AS admin_classified_at, cr.handled_at AS physically_handled_at";
    $from = "FROM alerts a
        LEFT JOIN bins b ON b.id = a.bin_id
        LEFT JOIN users au ON au.id = a.acknowledged_by
        LEFT JOIN users ru ON ru.id = a.resolved_by
        LEFT JOIN detection_logs dl ON dl.id = a.detection_log_id
        LEFT JOIN classification_reviews cr ON cr.detection_log_id = a.detection_log_id";

    // Lightweight feed para sa toast notifications: latest open alerts lang.
    if (($_GET['scope'] ?? '') === 'notifications') {
        $alerts = $pdo->query("$select $from WHERE a.status = 'open' ORDER BY a.id DESC LIMIT 100")->fetchAll();
        echo json_encode(['alerts' => $alerts, 'stats' => $stats]); exit;
    }

    $scope = ($_GET['scope'] ?? 'active') === 'resolved' ? 'resolved' : 'active';
    $page = max(1, (int)($_GET['page'] ?? 1));
    $perPage = (int)($_GET['per_page'] ?? 10);
    if (!in_array($perPage, [5, 10, 25, 50, 100], true)) $perPage = 10;
    $q = trim((string)($_GET['q'] ?? ''));
    $type = trim((string)($_GET['type'] ?? ''));
    $priority = strtolower(trim((string)($_GET['priority'] ?? '')));
    $sort = (string)($_GET['sort'] ?? 'newest');

    $where = [$scope === 'active' ? "a.status IN $activeStatuses" : "a.status = 'resolved'"];
    $params = [];
    if ($type !== '') { $where[] = 'a.alert_type = ?'; $params[] = $type; }
    if (in_array($priority, ['low', 'medium', 'high', 'critical'], true)) { $where[] = 'a.priority = ?'; $params[] = $priority; }
    if ($q !== '') {
        $like = '%' . $q . '%';
        $where[] = '(a.description LIKE ? OR a.alert_type LIKE ? OR b.name LIKE ? OR b.waste_type LIKE ? OR dl.waste_type LIKE ? OR cr.corrected_waste_type LIKE ?)';
        array_push($params, $like, $like, $like, $like, $like, $like);
    }
    $whereSql = 'WHERE ' . implode(' AND ', $where);

    $countStmt = $pdo->prepare("SELECT COUNT(*) $from $whereSql");
    $countStmt->execute($params);
    $total = (int)$countStmt->fetchColumn();
    $totalPages = max(1, (int)ceil($total / $perPage));
    if ($page > $totalPages) $page = $totalPages;
    $offset = ($page - 1) * $perPage;

    $order = match ($sort) {
        'oldest' => 'a.created_at ASC, a.id ASC',
        'priority' => "FIELD(a.priority,'critical','high','medium','low'), a.created_at DESC, a.id DESC",
        default => 'a.created_at DESC, a.id DESC',
    };
    $stmt = $pdo->prepare("$select $from $whereSql ORDER BY $order LIMIT $perPage OFFSET $offset");
    $stmt->execute($params);
    $alerts = $stmt->fetchAll();

    echo json_encode([
        'alerts' => $alerts,
        'stats' => $stats,
        'pagination' => [
            'page' => $page,
            'per_page' => $perPage,
            'total' => $total,
            'total_pages' => $totalPages,
            'from' => $total ? $offset + 1 : 0,
            'to' => $total ? min($offset + $perPage, $total) : 0,
        ],
    ]); exit;
}

if (!in_array($role, ['admin', 'maintenance'], true)) {
    http_response_code(403); echo json_encode(['error' => 'Maintenance authorization required']); exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$id = (int)($input['id'] ?? 0); $action = $input['action'] ?? ''; $note = trim($input['note'] ?? '');
if ($id <= 0 || !in_array($action, ['acknowledge', 'resolve'], true)) { http_response_code(422); echo json_encode(['error' => 'Invalid alert action']); exit; }
$status = $action === 'acknowledge' ? 'acknowledged' : 'resolved';
$field = $action === 'acknowledge' ? 'acknowledged' : 'resolved';
$allowed = $action === 'acknowledge' ? "status = 'open'" : "status IN ('open','acknowledged','admin_classified')";
$stmt = $pdo->prepare("UPDATE alerts SET status=?, {$field}_by=?, {$field}_at=NOW(), resolution_note=CASE WHEN ?='' THEN resolution_note ELSE ? END WHERE id=? AND {$allowed}");
$stmt->execute([$status, $userId, $note, $note, $id]);
if ($stmt->rowCount() === 0) { http_response_code(409); echo json_encode(['error' => 'Alert is already ' . ($action === 'acknowledge' ? 'acknowledged or resolved' : 'resolved')]); exit; }
$pdo->prepare('INSERT INTO maintenance_logs (user_id, activity_type, description, related_alert_id) VALUES (?,?,?,?)')->execute([$userId, "alert_$action", "Alert #$id was $status.", $id]);
echo json_encode(['ok' => true, 'status' => $status]);
