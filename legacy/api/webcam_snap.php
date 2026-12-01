<?php
// api/webcam_snap.php - Receive webcam snapshot from browser (JS canvas -> base64 or FormData)
// Saves to /uploads/latest.jpg for the ML/classify pipeline to consume.
header('Content-Type: application/json');
$dir = __DIR__ . '/../uploads';
if (!is_dir($dir)) mkdir($dir, 0777, true);

// Accept either multipart file (FormData) or base64 JSON
$saved = false;
$url = '';
$time = '';

if (isset($_FILES['snap']) && $_FILES['snap']['error'] === UPLOAD_ERR_OK) {
    $tmp = $_FILES['snap']['tmp_name'];
    $dest = $dir . '/latest.jpg';
    if (move_uploaded_file($tmp, $dest)) {
        $saved = true;
        $url = 'uploads/latest.jpg';
        $time = date('Y-m-d H:i:s');
    }
} elseif (!empty($_POST['image'])) {
    $data = $_POST['image'];
    // strip data URL prefix if present
    if (preg_match('/^data:image\/[^;]+;base64,/', $data)) {
        $data = preg_replace('/^data:image\/[^;]+;base64,/', '', $data);
    }
    $img = base64_decode($data, true);
    if ($img !== false) {
        $dest = $dir . '/latest.jpg';
        if (file_put_contents($dest, $img) !== false) {
            $saved = true;
            $url = 'uploads/latest.jpg?t=' . time();
            $time = date('Y-m-d H:i:s');
        }
    }
}

if (!$saved) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'No valid image received']);
    exit;
}

// keep last 10 snaps for history
$stamp = $dir . '/snap_' . date('Ymd_His') . '.jpg';
@copy($dir . '/latest.jpg', $stamp);
$files = glob($dir . '/snap_*.jpg');
if (count($files) > 10) {
    sort($files);
    foreach (array_slice($files, 0, count($files) - 10) as $old) @unlink($old);
}

echo json_encode(['ok' => true, 'url' => $url, 'time' => $time]);