<?php
// api/admin_review.php - Admin-assisted classification + physical handling.
//
// Ang admin classification kay HUMAN-VERIFIED guidance lang - WALAY motor
// command, walay system_commands insert. Ang maintenance worker mogamit ana
// para sa physical sorting.
//
// GET  (admin+maintenance): pending review queue with image + AI prediction.
// POST admin_classify (admin only): { review_id, waste_type } -> Plastic|Paper|Biodegradable
// POST physical_status (admin+maintenance): { review_id, physical_status }
header('Content-Type: application/json');
session_start();
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$role = $_SESSION['role'] ?? '';
$userId = (int)($_SESSION['user_id'] ?? 0);

if (($_SESSION['logged_in'] ?? false) !== true || !in_array($role, ['admin', 'maintenance'], true)) {
    http_response_code(403); echo json_encode(['error' => 'Authorization required']); exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $rows = $pdo->query("SELECT r.id AS review_id, r.status AS review_status, r.physical_status,
            r.predicted_waste_type, r.corrected_waste_type, r.confidence, r.image_path AS review_image,
            r.reviewed_at, r.handled_at,
            d.id AS detection_id, d.waste_type AS ai_waste_type, d.confidence AS ai_confidence,
            d.action_taken, d.image_path AS detection_image, d.created_at AS detected_at,
            u.username AS reviewer_name, h.username AS handler_name
        FROM classification_reviews r
        JOIN detection_logs d ON d.id = r.detection_log_id
        LEFT JOIN users u ON u.id = r.reviewed_by
        LEFT JOIN users h ON h.id = r.handled_by
        WHERE r.status IN ('needs_manual_inspection','admin_classified')
           OR r.physical_status IN ('pending_physical_inspection','physically_sorted','requires_further_inspection')
        ORDER BY r.id DESC LIMIT 200")->fetchAll();
    echo json_encode(['reviews' => $rows]); exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405); echo json_encode(['error' => 'GET or POST required']); exit;
}

$input = json_decode(file_get_contents('php://input'), true);
$reviewId = (int)($input['review_id'] ?? 0);
$action = $input['action'] ?? '';

if ($reviewId <= 0) { http_response_code(422); echo json_encode(['error' => 'Invalid review_id']); exit; }

$reviewStmt = $pdo->prepare('SELECT r.*, d.id AS detection_id FROM classification_reviews r JOIN detection_logs d ON d.id=r.detection_log_id WHERE r.id=?');
$reviewStmt->execute([$reviewId]);
$review = $reviewStmt->fetch();
if (!$review) { http_response_code(404); echo json_encode(['error' => 'Review not found']); exit; }

// ---------- Admin classification ----------
if ($action === 'admin_classify') {
    if ($role !== 'admin') { http_response_code(403); echo json_encode(['error' => 'Admin role required']); exit; }
    $wasteType = trim((string)($input['waste_type'] ?? ''));
    if (!in_array($wasteType, ['Plastic', 'Paper', 'Biodegradable'], true)) {
        http_response_code(422); echo json_encode(['error' => 'waste_type must be Plastic, Paper, or Biodegradable']); exit;
    }
    if ($review['status'] !== 'needs_manual_inspection') {
        http_response_code(409); echo json_encode(['error' => 'Review already classified']); exit;
    }

    $pdo->beginTransaction();
    try {
        // Human-verified category; original AI prediction preserved sa predicted_waste_type/detection_logs.
        $pdo->prepare("UPDATE classification_reviews
                       SET status='admin_classified', corrected_waste_type=?, reviewed_by=?, reviewed_at=NOW(),
                           physical_status='pending_physical_inspection'
                       WHERE id=?")->execute([$wasteType, $userId, $reviewId]);

        // Alert status -> admin_classified (alert magpabilin sa history, walay auto-resolve).
        $pdo->prepare("UPDATE alerts SET status='admin_classified'
                       WHERE detection_log_id=? AND status IN ('open','acknowledged')")
            ->execute([$review['detection_id']]);

        $pdo->prepare("INSERT INTO maintenance_logs (user_id, activity_type, description, related_review_id)
                       VALUES (?, 'admin_classification', ?, ?)")
            ->execute([$userId, "Review #$reviewId admin-classified as $wasteType (AI predicted " . ($review['predicted_waste_type'] ?? 'unknown') . " at {$review['confidence']}%).", $reviewId]);

        $pdo->commit();
        echo json_encode(['ok' => true, 'status' => 'admin_classified', 'waste_type' => $wasteType]);
    } catch (Throwable $e) {
        $pdo->rollBack(); http_response_code(422); echo json_encode(['error' => $e->getMessage()]);
    }
    exit;
}

// ---------- Physical handling status (maintenance) ----------
if ($action === 'physical_status') {
    $phys = trim((string)($input['physical_status'] ?? ''));
    if (!in_array($phys, ['pending_physical_inspection', 'physically_sorted', 'requires_further_inspection'], true)) {
        http_response_code(422); echo json_encode(['error' => 'Invalid physical_status']); exit;
    }
    if ($review['status'] !== 'admin_classified') {
        http_response_code(409); echo json_encode(['error' => 'Review must be admin-classified first']); exit;
    }

    $pdo->prepare("UPDATE classification_reviews SET physical_status=?, handled_by=?, handled_at=NOW() WHERE id=?")
        ->execute([$phys, $userId, $reviewId]);
    $pdo->prepare("INSERT INTO maintenance_logs (user_id, activity_type, description, related_review_id)
                   VALUES (?, 'physical_handling', ?, ?)")
        ->execute([$userId, "Review #$reviewId physical handling -> $phys.", $reviewId]);
    echo json_encode(['ok' => true, 'physical_status' => $phys]);
    exit;
}

http_response_code(422); echo json_encode(['error' => 'Unknown action']);
