<?php
// api/register.php - User registration
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['error' => 'POST only']); exit; }

require_once __DIR__ . '/../config/database.php';

$input = json_decode(file_get_contents('php://input'), true);
$username = trim($input['username'] ?? '');
$email = trim($input['email'] ?? '');
$password = $input['password'] ?? '';
// Public registration creates maintenance staff accounts only. Administrator
// accounts are created through the protected user-management endpoint.
$role = 'maintenance';

if (!$username || !$email || !$password) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Username, email, and password are required']);
    exit;
}

if (strlen($password) < 6) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Password must be at least 6 characters']);
    exit;
}

// Check existing
$chk = $pdo->prepare("SELECT id FROM users WHERE username=? OR email=?");
$chk->execute([$username, $email]);
if ($chk->fetch()) {
    http_response_code(409);
    echo json_encode(['ok' => false, 'error' => 'Username or email already exists']);
    exit;
}

$hash = password_hash($password, PASSWORD_DEFAULT);
$stmt = $pdo->prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?,?,?,?)");
if ($stmt->execute([$username, $email, $hash, $role])) {
    echo json_encode(['ok' => true, 'user' => ['id' => (int)$pdo->lastInsertId(), 'username' => $username, 'email' => $email, 'role' => $role]]);
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Registration failed']);
}
