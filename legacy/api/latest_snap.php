<?php
// api/latest_snap.php - Dashboard magkuha sa pinakabag-ong ESP32-CAM photo
header('Content-Type: application/json');
$f = __DIR__ . '/../uploads/latest.jpg';
if (!file_exists($f)) { echo json_encode(['has_snap' => false]); exit; }
echo json_encode(['has_snap' => true, 'url' => 'uploads/latest.jpg?t=' . filemtime($f), 'time' => date('Y-m-d H:i:s', filemtime($f))]);
