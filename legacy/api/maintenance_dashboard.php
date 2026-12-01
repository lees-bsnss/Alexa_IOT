<?php
// api/maintenance_dashboard.php - Comprehensive data for maintenance dashboard
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/../lib/DssService.php';

$maintenance = requireMaintenanceUser();

try {
    // Get stats
    $stats = [
        'total_bins' => 0,
        'needs_collection' => 0,
        'normal_bins' => 0,
        'connected_devices' => 0,
        'total_devices' => 0,
        'active_alerts' => 0,
        'recent_detections' => 0,
        'collected_today' => 0,
        'total_collections' => 0
    ];

    // Get total bins
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM bins");
    $stats['total_bins'] = (int)$stmt->fetch()['count'];

    // Get bins needing collection (fill_percent >= 80, Full/Near Full status,
    // or latest DSS Priority Score >= 60 = High Priority / Collect Immediately)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM bins WHERE fill_percent >= 80 OR status IN ('Full', 'Near Full', 'Almost Full')
        OR EXISTS (SELECT 1 FROM priority_score_history p WHERE p.bin_id = bins.id
                   AND p.priority_score >= 60
                   AND p.calculated_at = (SELECT MAX(calculated_at) FROM priority_score_history p2 WHERE p2.bin_id = bins.id))");
    $stats['needs_collection'] = (int)$stmt->fetch()['count'];

    // Get normal bins (fill_percent < 70 and status is Normal/Half/Empty)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM bins WHERE fill_percent < 70 AND status IN ('Normal', 'Half') AND EXISTS (SELECT 1 FROM fill_history f WHERE f.bin_id = bins.id)");
    $stats['normal_bins'] = (int)$stmt->fetch()['count'];

    // Get device connection status
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM system_status WHERE TIMESTAMPDIFF(SECOND,last_seen,NOW()) < 300");
    $stats['connected_devices'] = (int)$stmt->fetch()['count'];

    $stmt = $pdo->query("SELECT COUNT(*) as count FROM system_status");
    $stats['total_devices'] = (int)$stmt->fetch()['count'];

    // Get active alerts (last 24 hours)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM alerts WHERE status = 'open' AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)");
    $stats['active_alerts'] = (int)$stmt->fetch()['count'];

    // Get recent detections (last 24 hours)
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM detection_logs WHERE created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)");
    $stats['recent_detections'] = (int)$stmt->fetch()['count'];

    // Get today's completed collections
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM collection_records WHERE DATE(collected_at) = CURDATE() AND collection_status = 'completed'");
    $stats['collected_today'] = (int)$stmt->fetch()['count'];

    // Get total collections
    $stmt = $pdo->query("SELECT COUNT(*) as count FROM collection_records");
    $stats['total_collections'] = (int)$stmt->fetch()['count'];

    // Get bin data with additional info
    $stmt = $pdo->query("SELECT b.*, EXISTS(SELECT 1 FROM fill_history f WHERE f.bin_id = b.id) AS sensor_available FROM bins b ORDER BY b.waste_type");
    $bins = $stmt->fetchAll();

    // Get recent activity
    $stmt = $pdo->query("
        SELECT 'detection' as type, waste_type as description, created_at 
        FROM detection_logs 
        WHERE created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
        UNION ALL
        SELECT 'command' as type, CONCAT(waste_type, ' sorting command') as description, created_at 
        FROM system_commands 
        WHERE created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ORDER BY created_at DESC 
        LIMIT 10
    ");
    $recent_activity = $stmt->fetchAll();

    echo json_encode([
        'ok' => true,
        'stats' => $stats,
        'bins' => $bins,
        'recent_activity' => $recent_activity
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
