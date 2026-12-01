<?php
// api/latest_detection.php - Get the latest waste detection result
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

requireAuthenticatedUser();

try {
    $stmt = $pdo->prepare("
        SELECT waste_type, confidence, action_taken, created_at 
        FROM detection_logs 
        ORDER BY created_at DESC 
        LIMIT 1
    ");
    $stmt->execute();
    $result = $stmt->fetch();

    if ($result) {
        echo json_encode([
            'ok' => true,
            'waste_type' => $result['waste_type'],
            'confidence' => (float)$result['confidence'],
            'action_taken' => $result['action_taken'],
            'created_at' => $result['created_at']
        ]);
    } else {
        echo json_encode(['ok' => false, 'message' => 'No detections yet']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
}
