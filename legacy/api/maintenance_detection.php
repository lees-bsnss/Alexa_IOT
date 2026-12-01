<?php
// api/maintenance_detection.php - Data for maintenance detection page
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$maintenance = requireMaintenanceUser();

try {
    // Get detection stats
    $stats = [
        'total' => 0,
        'successful' => 0,
        'unidentified' => 0
    ];

    // Total detections (last 24 hours)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM detection_logs WHERE created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)");
    $stats['total'] = (int)$stmt->fetch()['count'];

    // Successful detections (auto-sort o human-confirmed sorting)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM detection_logs WHERE action_taken IN ('QUEUED_FOR_SORTING','MANUALLY_CONFIRMED_FOR_SORTING','MANUALLY_RECLASSIFIED_FOR_SORTING','MANUALLY_APPROVED_FOR_SORTING','SORTED_ON_DEVICE') AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)");
    $stats['successful'] = (int)$stmt->fetch()['count'];

    // Unclassified detections (walay sorting command, physical inspection Required)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM detection_logs WHERE action_taken = 'UNCLASSIFIED_WASTE' AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)");
    $stats['unidentified'] = (int)$stmt->fetch()['count'];

    // Get recent detections
    $stmt = $pdo->query("
        SELECT * FROM detection_logs 
        ORDER BY created_at DESC 
        LIMIT 20
    ");
    $detections = $stmt->fetchAll();

    echo json_encode([
        'ok' => true,
        'stats' => $stats,
        'detections' => $detections
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
