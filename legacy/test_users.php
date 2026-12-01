<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
$stmt = $pdo->query('SELECT id, username, email, role FROM users');
foreach ($stmt->fetchAll() as $u) {
    echo $u['id'] . ' | ' . $u['username'] . ' | ' . $u['email'] . ' | ' . $u['role'] . PHP_EOL;
}