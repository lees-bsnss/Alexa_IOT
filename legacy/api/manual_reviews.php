<?php
// Authorized maintenance review/reclassification for low-confidence results.
// Updated workflow: Confirm Category & Sort, Correct Category & Sort, Mark as Unidentified
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/constants.php';

// Only admin ug maintenance roles ang maka-review (walay 'operator' na)
if (!isset($_SESSION['logged_in']) || !in_array($_SESSION['role'] ?? '', ['admin', 'maintenance'], true)) {
    http_response_code(403); echo json_encode(['error' => 'Maintenance authorization required']); exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // Pagination parameters
    $page = max(1, (int)($_GET['page'] ?? 1));
    $limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
    $offset = ($page - 1) * $limit;

    // Get total count
    $countStmt = $pdo->query("SELECT COUNT(*) FROM classification_reviews WHERE status='needs_manual_inspection'");
    $total = (int)$countStmt->fetchColumn();

    // Only show recognized low-confidence reviews (exclude unidentified items)
    $rows = $pdo->prepare("
        SELECT r.*, d.waste_type, d.action_taken, d.created_at AS classified_at 
        FROM classification_reviews r 
        JOIN detection_logs d ON d.id=r.detection_log_id 
        WHERE r.status='needs_manual_inspection' 
        ORDER BY r.created_at ASC
        LIMIT ? OFFSET ?
    ");
    $rows->bindValue(1, $limit, PDO::PARAM_INT);
    $rows->bindValue(2, $offset, PDO::PARAM_INT);
    $rows->execute();
    $rows = $rows->fetchAll();

    echo json_encode([
        'reviews' => $rows,
        'pagination' => [
            'page' => $page,
            'limit' => $limit,
            'total' => $total,
            'total_pages' => (int)ceil($total / $limit)
        ]
    ]); exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405); echo json_encode(['error' => 'GET or POST required']); exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$reviewId = (int)($input['review_id'] ?? 0);
$action = $input['action'] ?? '';
$note = trim($input['note'] ?? '');
$correctedType = trim($input['corrected_waste_type'] ?? '');

if ($reviewId <= 0 || !in_array($action, ['confirm_category', 'correct_category', 'mark_unidentified'], true)) {
    http_response_code(422); echo json_encode(['error' => 'Invalid review action']); exit;
}

// For correct_category action, validate the corrected waste type
if ($action === 'correct_category') {
    if (!in_array($correctedType, ['Paper', 'Plastic', 'Biodegradable'], true)) {
        http_response_code(422); echo json_encode(['error' => 'Invalid corrected waste type. Must be Paper, Plastic, or Biodegradable.']); exit;
    }
}

$reviewStmt = $pdo->prepare('SELECT r.*, d.id AS detection_id FROM classification_reviews r JOIN detection_logs d ON d.id=r.detection_log_id WHERE r.id=?');
$reviewStmt->execute([$reviewId]); $review = $reviewStmt->fetch();
if (!$review || $review['status'] !== 'needs_manual_inspection') {
    http_response_code(409); echo json_encode(['error' => 'Review is unavailable or already completed']); exit;
}

// Final category nga i-sort (confirmed prediction o corrected type).
// Ang mark_unidentified walay sorting command so dili ma-check.
$finalType = $action === 'correct_category' ? $correctedType : $review['predicted_waste_type'];

// Check for existing sorting command to prevent duplicates (gamita ang final type)
if ($action !== 'mark_unidentified') {
    $existingCmd = $pdo->prepare("SELECT id FROM system_commands WHERE waste_type=? AND status='pending' AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)");
    $existingCmd->execute([$finalType]);
    if ($existingCmd->fetch()) {
        http_response_code(409); echo json_encode(['error' => "A sorting command for {$finalType} is already pending. Please wait for it to complete."]); exit;
    }
}

$newStatus = match ($action) {
    'confirm_category' => 'confirmed',
    'correct_category' => 'reclassified',
    'mark_unidentified' => 'unidentified',
    default => 'needs_manual_inspection'
};

$pdo->beginTransaction();
try {
    // Update classification_reviews with new status, corrected type, and reviewer info
    $updateReview = $pdo->prepare('
        UPDATE classification_reviews 
        SET status=?, corrected_waste_type=?, reviewed_by=?, reviewed_at=NOW(), resolution_note=? 
        WHERE id=?
    ');
    $correctedTypeForDb = ($action === 'correct_category') ? $correctedType : null;
    $updateReview->execute([$newStatus, $correctedTypeForDb, $_SESSION['user_id'], $note ?: null, $reviewId]);

    $detectionId = $review['detection_id'];
    $sortingQueued = false;

    if ($action === 'mark_unidentified') {
        // Mark detection as unclassified - NO sorting command created
        $pdo->prepare("UPDATE detection_logs SET action_taken='UNCLASSIFIED_WASTE' WHERE id=?")->execute([$detectionId]);
        
        // Create alert for Maintenance Staff - Physical Inspection Required
        $alertStmt = $pdo->prepare("
            INSERT INTO alerts (alert_type, description, detection_log_id, priority, status) 
            VALUES ('unclassified_waste', ?, ?, 'high', 'open')
        ");
        $description = "Unclassified Waste Detected - An unclassified waste item has been detected. This item could not be identified as Plastic, Paper, or Biodegradable. Maintenance personnel must physically inspect the waste item. Previously predicted as {$review['predicted_waste_type']} with {$review['confidence']}% confidence.";
        $alertStmt->execute([$description, $detectionId]);
        
    } elseif ($action === 'confirm_category') {
        // Confirm the predicted category and create sorting command.
        // Ang reviewer mismo ang mo-confirm so ang ubos-80% nga original
        // confidence DILI blocker — ang human verification mao ang authority.
        $type = $review['predicted_waste_type'];
        $confidence = (float)$review['confidence'];

        $angles = ['Paper' => GATE_ANGLE_PAPER, 'Plastic' => GATE_ANGLE_PLASTIC, 'Biodegradable' => GATE_ANGLE_BIODEGRADABLE];
        $gate_angle = $angles[$type];
        
        $pdo->prepare("INSERT INTO system_commands (waste_type, confidence, gate_angle, status) VALUES (?,?,?,'pending')")->execute([$type, $confidence, $gate_angle]);
        $pdo->prepare("UPDATE detection_logs SET waste_type=?, confidence=?, action_taken='MANUALLY_CONFIRMED_FOR_SORTING', gate_angle=? WHERE id=?")->execute([$type, $confidence, $gate_angle, $detectionId]);
        $sortingQueued = true;
        
    } elseif ($action === 'correct_category') {
        // Correct to a different category and create sorting command
        $type = $correctedType;
        $confidence = (float)$review['confidence'];
        
        // Validate the corrected type is a supported category
        if (!in_array($type, ['Paper', 'Plastic', 'Biodegradable'], true)) {
            throw new RuntimeException('Invalid corrected waste type.');
        }
        
        $angles = ['Paper' => GATE_ANGLE_PAPER, 'Plastic' => GATE_ANGLE_PLASTIC, 'Biodegradable' => GATE_ANGLE_BIODEGRADABLE];
        $gate_angle = $angles[$type];
        
        $pdo->prepare("INSERT INTO system_commands (waste_type, confidence, gate_angle, status) VALUES (?,?,?,'pending')")->execute([$type, $confidence, $gate_angle]);
        $pdo->prepare("UPDATE detection_logs SET waste_type=?, confidence=?, action_taken='MANUALLY_RECLASSIFIED_FOR_SORTING', gate_angle=? WHERE id=?")->execute([$type, $confidence, $gate_angle, $detectionId]);
        $sortingQueued = true;
    }

    // Resolve related low_confidence_classification alert
    $pdo->prepare('UPDATE alerts SET status=\'resolved\', resolved_by=?, resolved_at=NOW(), resolution_note=? WHERE detection_log_id=? AND alert_type=\'low_confidence_classification\' AND status != \'resolved\'')->execute([$_SESSION['user_id'], $note ?: "Manual review: $action", $detectionId]);
    
    // Log maintenance activity
    $actionLabel = match ($action) {
        'confirm_category' => 'Confirmed Category & Sort',
        'correct_category' => 'Corrected Category & Sort',
        'mark_unidentified' => 'Marked as Unidentified',
        default => $action
    };
    $pdo->prepare('INSERT INTO maintenance_logs (user_id, activity_type, description, related_review_id) VALUES (?,?,?,?)')->execute([$_SESSION['user_id'], 'manual_classification_review', "Review #$reviewId: $actionLabel.", $reviewId]);
    
    $pdo->commit();
    echo json_encode(['ok' => true, 'status' => $newStatus, 'sorting_queued' => $sortingQueued, 'corrected_waste_type' => $correctedTypeForDb]);
} catch (Throwable $e) {
    $pdo->rollBack(); http_response_code(422); echo json_encode(['error' => $e->getMessage()]);
}