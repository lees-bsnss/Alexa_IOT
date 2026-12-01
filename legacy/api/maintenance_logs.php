<?php
// api/maintenance_logs.php - Maintenance logs for maintenance dashboard
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$maintenance = requireMaintenanceUser();

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $activityType = trim((string)($input['activity_type'] ?? ''));
        $description = trim((string)($input['description'] ?? ''));
        $relatedAlertId = isset($input['related_alert_id']) ? filter_var($input['related_alert_id'], FILTER_VALIDATE_INT) : null;
        $relatedReviewId = isset($input['related_review_id']) ? filter_var($input['related_review_id'], FILTER_VALIDATE_INT) : null;

        if (!$activityType || !$description || mb_strlen($description) > 2000) {
            http_response_code(422);
            echo json_encode(['error' => 'Provide activity type and description (max 2000 chars).']);
            exit;
        }

        $stmt = $pdo->prepare('INSERT INTO maintenance_logs (user_id, activity_type, description, related_alert_id, related_review_id) VALUES (?,?,?,?,?)');
        $stmt->execute([$maintenance['id'], $activityType, $description, $relatedAlertId, $relatedReviewId]);
        activityLog($pdo, $maintenance['id'], 'maintenance_log_created', "Created maintenance log: $activityType");
        echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'GET or POST only']);
        exit;
    }

    $stats = [
        'total' => (int)$pdo->query('SELECT COUNT(*) FROM maintenance_logs')->fetchColumn(),
        'recent' => (int)$pdo->query("SELECT COUNT(*) FROM maintenance_logs WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)")->fetchColumn(),
        'by_type' => [],
    ];

    // Get breakdown by activity type
    $stmt = $pdo->query("SELECT activity_type, COUNT(*) as count FROM maintenance_logs GROUP BY activity_type");
    $stats['by_type'] = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

    $logs = $pdo->query("SELECT
            ml.id,
            ml.activity_type,
            ml.description,
            ml.related_alert_id,
            ml.related_review_id,
            ml.created_at,
            u.username AS performed_by
        FROM maintenance_logs ml
        LEFT JOIN users u ON u.id = ml.user_id
        ORDER BY ml.created_at DESC
        LIMIT 50")->fetchAll();

    echo json_encode(['ok' => true, 'stats' => $stats, 'logs' => $logs]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}