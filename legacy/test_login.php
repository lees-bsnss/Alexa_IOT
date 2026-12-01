<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
$username = 'admin';
$password = 'password';

$stmt = $pdo->prepare('SELECT id, username, email, password_hash, role FROM users WHERE username=? OR email=?');
$stmt->execute([$username, $username]);
$user = $stmt->fetch();

if ($user && password_verify($password, $user['password_hash'])) {
    echo "User found:\n";
    echo "ID: " . $user['id'] . "\n";
    echo "Username: " . $user['username'] . "\n";
    echo "Email: " . $user['email'] . "\n";
    echo "Role: " . $user['role'] . "\n";
    
    $redirect = match ($user['role']) {
        'admin' => 'admin_dashboard.html',
        'maintenance', 'operator' => 'maintenance_dashboard.html',
        default => 'index.html'
    };
    echo "Redirect: " . $redirect . "\n";
} else {
    echo "Login failed\n";
}