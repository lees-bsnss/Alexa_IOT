<?php
// api/auto_classify.php - Automatic ML classification for webcam images
// Accepts: POST with image file or image_path
// Returns: JSON with waste_type and confidence
header('Content-Type: application/json');

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/constants.php';
require_once __DIR__ . '/../lib/Auth.php';

$user = requireAuthenticatedUser();
if (!in_array($user['role'], ['admin', 'maintenance'], true)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Classification access required']);
    exit;
}

$image_path = null;

// Check for uploaded file
if (isset($_FILES['image']) && $_FILES['image']['error'] === UPLOAD_ERR_OK) {
    $tmp = $_FILES['image']['tmp_name'];
    $upload_dir = __DIR__ . '/../uploads';
    if (!is_dir($upload_dir)) mkdir($upload_dir, 0777, true);
    
    $image_path = $upload_dir . '/classify_' . time() . '.jpg';
    if (!move_uploaded_file($tmp, $image_path)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Failed to save uploaded image']);
        exit;
    }
}
// Check for existing image path
elseif (!empty($_POST['image_path'])) {
    $path = $_POST['image_path'];
    if (str_contains($path, '..') || !preg_match('#^uploads/[A-Za-z0-9_./-]+\\.(jpg|jpeg|png)$#i', $path)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid image_path']);
        exit;
    }
    $image_path = __DIR__ . '/../' . $path;
    if (!file_exists($image_path)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Image not found']);
        exit;
    }
}
// Use latest.jpg if no image specified
else {
    $image_path = __DIR__ . '/../uploads/latest.jpg';
    if (!file_exists($image_path)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'No image available for classification']);
        exit;
    }
}

// Try to use Python ML model first
$python_script = __DIR__ . '/classify_image.py';
$model_path = __DIR__ . '/../converted_tflite/model_unquant.tflite';
$result = null;

if (file_exists($python_script) && file_exists($model_path)) {
    // python3 sa Linux/macOS; python sa Windows
    $python_bin = trim((string)@shell_exec('python --version 2>&1')) !== '' ? 'python' : 'python3';
    $command = escapeshellcmd($python_bin) . ' ' . escapeshellarg($python_script) . ' ' . escapeshellarg($image_path);
    $output = shell_exec($command);
    
    if ($output) {
        $result = json_decode($output, true);
        if ($result && isset($result['waste_type'])) {
            error_log("TensorFlow classification successful: " . $output);
        }
    }
}

// Fallback: Simulation only if model not available or failed
if (!$result) {
    error_log("TensorFlow model not available or failed, using simulation");
    // Use a hash of the image to get consistent results
    $hash = md5_file($image_path);
    $confidence_hex = hexdec(substr($hash, 2, 2));
    $confidence = 50 + ($confidence_hex % 50); // 50-99%
    
    // 10% chance of unidentified object in simulation
    if ($confidence_hex % 10 === 0) {
        $result = [
            'waste_type' => 'Unidentified',
            'confidence' => $confidence,
            'all_predictions' => [
                'Paper' => 33.0,
                'Plastic' => 33.0,
                'Biodegradable' => 34.0
            ],
            'unidentified' => true
        ];
    } else {
        $types = ['Paper', 'Plastic', 'Biodegradable'];
        $type_index = hexdec(substr($hash, 0, 2)) % 3;
        
        $result = [
            'waste_type' => $types[$type_index],
            'confidence' => $confidence,
            'all_predictions' => [
                'Paper' => $type_index === 0 ? $confidence : 15.0,
                'Plastic' => $type_index === 1 ? $confidence : 15.0,
                'Biodegradable' => $type_index === 2 ? $confidence : 15.0
            ],
            'unidentified' => false
        ];
    }
}

// Save classification to database
try {
    $pdo->beginTransaction();
    $waste_type = $result['waste_type'];
    $confidence = $result['confidence'];
    $is_unidentified = $result['unidentified'] ?? false;
    // Persist detection media + raw model output para sa tanan outcomes
    $model_output = json_encode($result['all_predictions'] ?? null);

    // OUTCOME C: Unclassified Waste - Not Supported or Cannot Be Identified
    // Separate alert workflow: NO review queue entry, NO sorting command, NO servo.
    if ($is_unidentified) {
        $stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'UNCLASSIFIED_WASTE',?,?)");
        $stmt->execute([$waste_type, $confidence, basename($image_path), $model_output]);
        $detection_id = (int)$pdo->lastInsertId();

        // Create alert for Maintenance Staff - Physical Inspection Required.
        // Isang alert lang per detection para walay duplicates.
        $dup = $pdo->prepare("SELECT id FROM alerts WHERE detection_log_id=? AND alert_type='unclassified_waste' LIMIT 1");
        $dup->execute([$detection_id]);
        if (!$dup->fetch()) {
            $alert_stmt = $pdo->prepare("
                INSERT INTO alerts (alert_type, description, detection_log_id, priority, status)
                VALUES ('unclassified_waste', ?, ?, 'high', 'open')
            ");
            $description = "Unclassified Waste Detected - An unclassified waste item has been detected. This item could not be identified as Plastic, Paper, or Biodegradable. Maintenance personnel must physically inspect the waste item. Model output: " . substr($model_output, 0, 200);
            $alert_stmt->execute([$description, $detection_id]);
        }

        $result['action'] = 'UNCLASSIFIED_WASTE';
        $result['needs_physical_inspection'] = true;
        $result['message'] = 'Unclassified Waste - Physical Inspection Required by Maintenance Staff';
        $result['detection_id'] = $detection_id;
    }
    // OUTCOME A: Recognized Classification - Confidence >= 80% (Automatic Sorting)
    elseif ($confidence >= CONFIDENCE_THRESHOLD) {
        $angles = ['Paper' => GATE_ANGLE_PAPER, 'Plastic' => GATE_ANGLE_PLASTIC, 'Biodegradable' => GATE_ANGLE_BIODEGRADABLE];
        $gate_angle = $angles[$waste_type];

        $stmt = $pdo->prepare("INSERT INTO system_commands (waste_type, confidence, gate_angle, status) VALUES (?,?,?,'pending')");
        $stmt->execute([$waste_type, $confidence, $gate_angle]);

        $stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, gate_angle, image_path, model_output) VALUES (?,?,'QUEUED_FOR_SORTING',?,?,?)");
        $stmt->execute([$waste_type, $confidence, $gate_angle, basename($image_path), $model_output]);

        $result['action'] = 'QUEUED_FOR_SORTING';
        $result['gate_angle'] = $gate_angle;
        $result['message'] = 'Automatic sorting initiated';
    }
    // OUTCOME B: Recognized Classification - Confidence < 80% (Pending Review via Alerts)
    else {
        $stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, image_path, model_output) VALUES (?,?,'REJECTED_LOW_CONFIDENCE',?,?)");
        $stmt->execute([$waste_type, $confidence, basename($image_path), $model_output]);
        $detection_id = (int)$pdo->lastInsertId();

        $review = $pdo->prepare("INSERT INTO classification_reviews (detection_log_id, image_path, predicted_waste_type, confidence) VALUES (?,?,?,?)");
        $review->execute([$detection_id, basename($image_path), $waste_type, $confidence]);

        // Low-confidence alert sa Alerts module (hiwalay sa unclassified_waste).
        // Ang sorting command MAGTUNGA LANG human ma-confirm sa review.
        $alert_stmt = $pdo->prepare("
            INSERT INTO alerts (alert_type, description, detection_log_id, priority, status)
            VALUES ('low_confidence_classification', ?, ?, 'high', 'open')
        ");
        $alert_stmt->execute([
            "Low-confidence classification: predicted {$waste_type} at {$confidence}%. Physical verification required before sorting - no servo command was issued.",
            $detection_id
        ]);

        $result['action'] = 'REJECTED_LOW_CONFIDENCE';
        $result['needs_manual_review'] = true;
        $result['message'] = 'Low confidence - verification required in Alerts';
        $result['detection_id'] = $detection_id;
    }
    
    $pdo->commit();
    echo json_encode(['ok' => true, 'result' => $result]);

} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Database error: ' . $e->getMessage()]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Server error: ' . $e->getMessage()]);
}