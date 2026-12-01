<?php
// Actual alert records for the maintenance dashboard. Alerts are created by
// the existing IoT/classification flows through AlertService.php.
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

requireMaintenanceUser();

try {
    // POST: Acknowledge or resolve alerts
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $action = $input['action'] ?? '';
        $alertId = (int)($input['alert_id'] ?? 0);
        
        if (!$alertId || !in_array($action, ['acknowledge', 'resolve'], true)) {
            http_response_code(422);
            echo json_encode(['error' => 'Invalid action or alert_id']);
            exit;
        }
        
        if ($action === 'acknowledge') {
            $stmt = $pdo->prepare("UPDATE alerts SET status = 'acknowledged', acknowledged_by = ?, acknowledged_at = NOW() WHERE id = ? AND status = 'open'");
            $stmt->execute([$maintenance['id'], $alertId]);
        } elseif ($action === 'resolve') {
            $stmt = $pdo->prepare("UPDATE alerts SET status = 'resolved', resolved_by = ?, resolved_at = NOW() WHERE id = ? AND status IN ('open', 'acknowledged', 'admin_classified')");
            $stmt->execute([$maintenance['id'], $alertId]);
        }
        
        echo json_encode(['ok' => true]);
        exit;
    }
    
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'GET or POST only']);
        exit;
    }

    $stats = [
        'total' => (int)$pdo->query('SELECT COUNT(*) FROM alerts')->fetchColumn(),
        'recent' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)")->fetchColumn(),
        'resolved' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE status = 'resolved'")->fetchColumn(),
        'unclassified' => (int)$pdo->query("SELECT COUNT(*) FROM alerts WHERE alert_type = 'unclassified_waste' AND status = 'open'")->fetchColumn(),
    ];

    $alerts = $pdo->query("SELECT
            a.id,
            a.alert_type,
            a.description,
            a.priority,
            a.status,
            a.created_at,
            b.name AS bin_name,
            b.waste_type AS waste_type,
            a.detection_log_id,
            CASE WHEN a.status = 'open' THEN 'unread' ELSE 'read' END AS read_status
        FROM alerts a
        LEFT JOIN bins b ON b.id = a.bin_id
        ORDER BY 
            CASE WHEN a.alert_type = 'unclassified_waste' AND a.status = 'open' THEN 0
                 WHEN a.alert_type = 'dss_priority' AND a.status IN ('open','acknowledged') THEN 1 ELSE 2 END,
            FIELD(a.status, 'open', 'acknowledged', 'resolved'),
            FIELD(a.priority, 'critical', 'high', 'medium', 'low'),
            a.created_at DESC
        LIMIT 50")->fetchAll();

    // Add detection image + admin review info for waste alerts
    foreach ($alerts as &$alert) {
        if (in_array($alert['alert_type'], ['unclassified_waste','low_confidence_classification'], true) && $alert['detection_log_id']) {
            $detect = $pdo->prepare("SELECT dl.id, dl.waste_type, dl.confidence, dl.created_at, dl.image_path,
                    r.id AS review_id, r.status AS review_status, r.corrected_waste_type,
                    r.physical_status, r.reviewed_at, r.handled_at
                FROM detection_logs dl
                LEFT JOIN classification_reviews r ON r.detection_log_id = dl.id
                WHERE dl.id = ?");
            $detect->execute([$alert['detection_log_id']]);
            $detection = $detect->fetch();
            if ($detection) {
                $alert['detection_image'] = $detection['image_path'] ?? null;
                $alert['detection_waste_type'] = $detection['waste_type'];
                $alert['detection_confidence'] = $detection['confidence'];
                $alert['detection_timestamp'] = $detection['created_at'];
                $alert['review_id'] = $detection['review_id'] ?? null;
                $alert['review_status'] = $detection['review_status'] ?? null;
                $alert['admin_waste_type'] = $detection['corrected_waste_type'] ?? null;
                $alert['physical_status'] = $detection['physical_status'] ?? null;
                $alert['admin_classified_at'] = $detection['reviewed_at'] ?? null;
                $alert['handled_at'] = $detection['handled_at'] ?? null;
            }
        }
    }
    unset($alert);

    echo json_encode(['ok' => true, 'stats' => $stats, 'alerts' => $alerts]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}