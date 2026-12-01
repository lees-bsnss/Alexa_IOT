<?php
// api/login.php - User login with session
session_start();
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['error' => 'POST only']); exit; }

require_once __DIR__ . '/../config/database.php';

$input = json_decode(file_get_contents('php://input'), true);
$username = trim($input['username'] ?? '');
$password = $input['password'] ?? '';

if (!$username || !$password) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Username and password required']);
    exit;
}

$hasActiveFlag = (bool)$pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='is_active'")->fetchColumn();
$sql = 'SELECT id, username, email, password_hash, role' . ($hasActiveFlag ? ', is_active' : '') . ' FROM users WHERE username=? OR email=?';
$stmt = $pdo->prepare($sql);
$stmt->execute([$username, $username]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Invalid username or password']);
    exit;
}
if ($hasActiveFlag && !(int)$user['is_active']) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'This account has been deactivated. Contact an administrator.']);
    exit;
}

session_regenerate_id(true);
$_SESSION['user_id'] = (int)$user['id'];
$_SESSION['username'] = $user['username'];
$_SESSION['email'] = $user['email'];
$_SESSION['role'] = $user['role'];
$_SESSION['logged_in'] = true;

$redirect = match ($user['role']) {
    'admin' => 'index.html',
    'maintenance' => 'maintenance_dashboard.html',
    default => 'index.html'
};

echo json_encode([
    'ok' => true,
    'user' => [
        'id' => (int)$user['id'],
        'username' => $user['username'],
        'email' => $user['email'],
        'role' => $user['role']
    ],
    'message' => 'Login successful',
    'redirect' => $redirect
]);
