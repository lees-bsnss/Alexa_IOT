<?php
// api/upload_snap.php - Dawaton ang JPEG gikan sa ESP32-CAM (wireless), i-save sa /uploads/latest.jpg
header('Content-Type: application/json');
$dir = __DIR__ . '/../uploads';
if (!is_dir($dir)) mkdir($dir, 0777, true);
if (!isset($_FILES['snap']) || $_FILES['snap']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'No snap uploaded']);
    exit;
}
$tmp = $_FILES['snap']['tmp_name'];
$dest = $dir . '/latest.jpg';
if (!move_uploaded_file($tmp, $dest)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Save failed']);
    exit;
}
// copy with timestamp para history (keep last 10 ra para dili mubug-at ang folder -> LAG sa file listing)
$stamp = $dir . '/snap_' . date('Ymd_His') . '.jpg';
@copy($dest, $stamp);
$files = glob($dir . '/snap_*.jpg');
if (count($files) > 10) {
    sort($files);
    foreach (array_slice($files, 0, count($files) - 10) as $old) @unlink($old);
}
echo json_encode(['ok' => true, 'url' => 'uploads/latest.jpg', 'time' => date('Y-m-d H:i:s')]);
