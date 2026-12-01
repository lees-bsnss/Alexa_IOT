
<?php
// api/receive.php

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-API-KEY');

require_once __DIR__ . '/../config/config.php';

// Handle OPTIONS
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// Verify API key
$apiKey = $_SERVER['HTTP_X_API_KEY'] ?? '';

if ($apiKey !== API_KEY) {
    http_response_code(401);
    echo json_encode([
        'success' => false,
        'error' => 'Invalid or missing API key'
    ]);
    exit();
}

// Allow POST only
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed'
    ]);
    exit();
}

// Get JSON input
$input = json_decode(file_get_contents('php://input'), true);

if (!is_array($input)) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => 'Invalid JSON body'
    ]);
    exit();
}

// ==================================
// PLACE YOUR CODE HERE
// ==================================

$deviceId = trim($input['device_id'] ?? '');
$temperature = $input['temperature'] ?? null;
$humidity = $input['humidity'] ?? null;
$pressure = $input['pressure'] ?? null;
$rssi = $input['rssi'] ?? null;

if (
    $deviceId === '' ||
    !is_numeric($temperature) ||
    !is_numeric($humidity) ||
    !is_numeric($pressure) ||
    !is_numeric($rssi)
) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => 'Invalid sensor data'
    ]);
    exit();
}

// ==================================
// DATABASE CONNECTION
// ==================================

try {
    $dsn = "mysql:host=" . DB_HOST .
           ";port=" . DB_PORT .
           ";dbname=" . DB_NAME .
           ";charset=utf8mb4";

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);

    $stmt = $pdo->prepare("
        INSERT INTO esp32_data
        (device_id, temperature, humidity, pressure, rssi)
        VALUES
        (:device_id, :temperature, :humidity, :pressure, :rssi)
    ");

    $stmt->execute([
        ':device_id' => $deviceId,
        ':temperature' => $temperature,
        ':humidity' => $humidity,
        ':pressure' => $pressure,
        ':rssi' => $rssi
    ]);

    http_response_code(201);

    echo json_encode([
        'success' => true,
        'message' => 'Data received successfully',
        'id' => (int)$pdo->lastInsertId()
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Database error'
    ]);
}
