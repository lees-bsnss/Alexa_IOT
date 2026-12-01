<?php
// api/classify.php
// POST JSON: { "waste_type": "Paper|Plastic|Biodegradable", "confidence": 0-100 }
// Logic nimo: 81-100% = open flap (queue command), <=80% = reject, walay mahitabo
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/constants.php';
require_once __DIR__ . '/../lib/AlertService.php';
require_once __DIR__ . '/../lib/Auth.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin', 'maintenance'], true)) {
    http_response_code(403);
    echo json_encode(['error' => 'Classification access required']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$rawType = trim($input['waste_type'] ?? '');
$confidence = isset($input['confidence']) ? (float)$input['confidence'] : -1;
$imagePath = trim($input['image_path'] ?? '');
if ($imagePath !== '' && (str_contains($imagePath, '..') || !preg_match('#^uploads/[A-Za-z0-9_./-]+\\.(jpg|jpeg|png)$#i', $imagePath))) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid image_path']);
    exit;
}

// Normalize labels (fix typo "Biodegrable" gikan sa labels.txt + case-insensitive)
$map = [
  'paper' => 'Paper',
  'plastic' => 'Plastic',
  'biodegradable' => 'Biodegradable',
  'biodegrable' => 'Biodegradable',
  'bio' => 'Biodegradable',
];
$wasteType = $map[strtolower($rawType)] ?? '';

$allowed = ['Paper', 'Plastic', 'Biodegradable'];
if (!in_array($wasteType, $allowed, true) || $confidence < 0 || $confidence > 100) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid waste_type or confidence', 'got' => $rawType]);
    exit;
}

if ($confidence >= CONFIDENCE_THRESHOLD) {
    $angles = ['Paper' => GATE_ANGLE_PAPER, 'Plastic' => GATE_ANGLE_PLASTIC, 'Biodegradable' => GATE_ANGLE_BIODEGRADABLE];
    $gateAngle = $angles[$wasteType];

    $stmt = $pdo->prepare("INSERT INTO system_commands (waste_type, confidence, gate_angle, status) VALUES (?,?,?,'pending')");
    $stmt->execute([$wasteType, $confidence, $gateAngle]);

    $stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, gate_angle) VALUES (?,?,'QUEUED_FOR_SORTING',?)");
    $stmt->execute([$wasteType, $confidence, $gateAngle]);

    echo json_encode(['result' => 'FLAP', 'gate_angle' => $gateAngle, 'command_id' => $pdo->lastInsertId(), 'message' => "$wasteType $confidence% -> gate opens"]);
} else {
    $stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken) VALUES (?,?,'REJECTED_LOW_CONFIDENCE')");
    $stmt->execute([$wasteType, $confidence]);
    $detectionId = (int)$pdo->lastInsertId();
    $review = $pdo->prepare("INSERT INTO classification_reviews (detection_log_id, image_path, predicted_waste_type, confidence) VALUES (?,?,?,?)");
    $review->execute([$detectionId, $imagePath ?: null, $wasteType, $confidence]);
    $reviewId = (int)$pdo->lastInsertId();
    createOpenAlert($pdo, 'low_confidence_classification', "Classification requires manual inspection: $wasteType at $confidence%.", null, $detectionId, 'high');
    echo json_encode(['result' => 'NEEDS_MANUAL_INSPECTION', 'review_id' => $reviewId, 'classification_id' => $detectionId, 'status' => 'Needs Manual Inspection', 'message' => "Confidence $confidence% is below 80%; no sorting command was sent."]);
}
