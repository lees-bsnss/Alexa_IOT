<?php
// api/maintenance_dss.php - DSS priority data for maintenance dashboard
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
require_once __DIR__ . '/../lib/DssService.php';

$maintenance = requireMaintenanceUser();

try {
    // Calculate DSS priorities using existing service
    // Priority snapshots are persisted by update_fill.php when a real IoT
    // reading arrives. Dashboard polling must remain read-only.
    $dss = calculateDssPriorities($pdo);
    
    echo json_encode([
        'ok' => true,
        'dss' => $dss
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
