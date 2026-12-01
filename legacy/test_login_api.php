<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

$username = 'admin';
$password = 'password';

$stmt = $pdo->prepare('SELECT id, username, email, password_hash, role FROM users WHERE username=? OR email=?');
$stmt->execute([$username, $username]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Invalid username or password']);
    exit;
}

session_regenerate_id(true);
$_SESSION['user_id'] = (int)$user['id'];
$_SESSION['username'] = $user['username'];
$_SESSION['email'] = $user['email'];
$_SESSION['role'] = $user['role'];
$_SESSION['logged_in'] = true;

$redirect = match ($user['role']) {
    'admin' => 'admin_dashboard.html',
    'maintenance', 'operator' => 'maintenance_dashboard.html',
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