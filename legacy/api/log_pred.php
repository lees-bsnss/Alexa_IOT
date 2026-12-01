<?php
// api/log_pred.php - Log sa raw scores gikan sa imong trained TFLite (proof nga ga-dagan jud)
// POST JSON: { "scores": [0.02, 0.95, 0.03], "labels": ["Paper","Plastic","Biodegradable"] }
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
$input = json_decode(file_get_contents('php://input'), true);
$scores = $input['scores'] ?? [];
$labels = $input['labels'] ?? [];
if (!is_array($scores) || count($scores) < 2) {
    http_response_code(400);
    echo json_encode(['ok' => false]);
    exit;
}
try {
  $pdo->exec("CREATE TABLE IF NOT EXISTS ml_predictions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    paper DECIMAL(6,4) DEFAULT NULL, plastic DECIMAL(6,4) DEFAULT NULL, bio DECIMAL(6,4) DEFAULT NULL,
    winner VARCHAR(30) DEFAULT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )");
  $vals = array_values($scores);
  $best = 0;
  foreach ($vals as $i => $v) if ($v > $vals[$best]) $best = $i;
  $winner = $labels[$best] ?? ('Class' . $best);
  $stmt = $pdo->prepare("INSERT INTO ml_predictions (paper, plastic, bio, winner) VALUES (?,?,?,?)");
  $stmt->execute([$vals[0] ?? null, $vals[1] ?? null, $vals[2] ?? null, $winner]);
  echo json_encode(['ok' => true, 'winner' => $winner]);
} catch (Exception $e) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
}
