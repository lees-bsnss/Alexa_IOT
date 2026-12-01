<?php
// api/device_capture.php - OPTIONAL legacy/manual JPEG upload endpoint.
// Ang current ESP32-CAM firmware ay UART-only; endpoint ini-retain para sa
// historical/manual image uploads. Open auth sama sa update_fill.php.
// POST multipart: file field "capture" + fields label, confidence, outcome, ts.
// Response: { "ok": true, "image": "device_YYYYMMDD_HHMMSS_xxxx.jpg" }
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405); echo json_encode(['error' => 'POST required']); exit;
}
if (empty($_FILES['capture']) || $_FILES['capture']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400); echo json_encode(['error' => 'No capture uploaded']); exit;
}

$tmp = $_FILES['capture']['tmp_name'];
$info = @getimagesize($tmp);
if (!$info || $info[2] !== IMAGETYPE_JPEG) {
    http_response_code(422); echo json_encode(['error' => 'Not a valid JPEG image']); exit;
}
if ($_FILES['capture']['size'] > 512 * 1024) {
    http_response_code(413); echo json_encode(['error' => 'Image too large']); exit;
}

$dir = __DIR__ . '/../uploads';
if (!is_dir($dir)) mkdir($dir, 0777, true);

$fname = 'device_' . date('Ymd_His') . '_' . bin2hex(random_bytes(3)) . '.jpg';
$dest = $dir . '/' . $fname;
if (!move_uploaded_file($tmp, $dest)) {
    http_response_code(500); echo json_encode(['error' => 'Save failed']); exit;
}

// Minimal metadata para sa traceability (walay sensitive data).
$meta = [
    'label' => substr((string)($_POST['label'] ?? ''), 0, 30),
    'confidence' => isset($_POST['confidence']) ? (float)$_POST['confidence'] : null,
    'outcome' => substr((string)($_POST['outcome'] ?? ''), 0, 30),
    'device_ts' => substr((string)($_POST['ts'] ?? ''), 0, 40),
    'ip' => $_SERVER['REMOTE_ADDR'] ?? '',
];
file_put_contents($dir . '/' . $fname . '.json', json_encode($meta));

echo json_encode(['ok' => true, 'image' => $fname]);
