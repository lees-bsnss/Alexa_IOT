<?php
// api/dss_priority.php - DSS Priority Calculator
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/DssService.php';
require_once __DIR__ . '/../lib/Auth.php';
requireAuthenticatedUser();
$results = calculateDssPriorities($pdo);
echo json_encode(['success' => true, 'dss_results' => $results, 'highest_priority' => $results[0] ?? null, 'total_compartments' => count($results), 'formula' => 'PS = (0.70 x FL) + (0.30 x HT)', 'historical_trend_method' => 'Seven-day accumulated positive fill change per day, normalized against the fastest compartment. Insufficient history uses a documented neutral score of 50.', 'generated_at' => date('Y-m-d H:i:s')]);

