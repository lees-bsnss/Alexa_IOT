<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
$stmt = $pdo->query('SELECT id, username, email, role, is_active FROM users ORDER BY id');
foreach ($stmt->fetchAll() as $u) {
    echo $u['id'] . ' | ' . $u['username'] . ' | ' . $u['email'] . ' | ' . $u['role'] . ' | ' . ($u['is_active'] ?? 'N/A') . PHP_EOL;
}