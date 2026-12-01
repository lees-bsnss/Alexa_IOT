<?php
// api/maintenance_monitoring.php - Data for maintenance monitoring page
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$maintenance = requireMaintenanceUser();

try {
    // Get bins
    $stmt = $pdo->query("SELECT b.*, EXISTS(SELECT 1 FROM fill_history f WHERE f.bin_id = b.id) AS sensor_available FROM bins b ORDER BY b.waste_type");
    $bins = $stmt->fetchAll();

    // Get device status
    $stmt = $pdo->query("SELECT * FROM system_status ORDER BY last_seen DESC");
    $devices = $stmt->fetchAll();

    // Calculate seconds since update for each device
    $now = time();
    foreach ($devices as &$device) {
        $last_seen = strtotime($device['last_seen']);
        $device['seconds_since_update'] = $now - $last_seen;
    }

    echo json_encode([
        'ok' => true,
        'bins' => $bins,
        'devices' => $devices
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
