<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';

// Alter the role enum to include 'maintenance'
try {
    $pdo->exec("ALTER TABLE users MODIFY COLUMN role ENUM('admin','maintenance') NOT NULL DEFAULT 'maintenance'");
    echo "Altered role enum to include 'maintenance'\n";
} catch (PDOException $e) {
    echo "Error altering table: " . $e->getMessage() . "\n";
}

// Convert existing 'operator' roles to 'maintenance'
$stmt = $pdo->prepare("UPDATE users SET role = 'maintenance' WHERE role = 'operator'");
$stmt->execute();
echo "Converted " . $stmt->rowCount() . " operator accounts to maintenance\n";

// Fix NULL/empty role (set to maintenance)
$stmt = $pdo->prepare("UPDATE users SET role = 'maintenance' WHERE role IS NULL OR role = ''");
$stmt->execute();
echo "Fixed " . $stmt->rowCount() . " NULL/empty roles to maintenance\n";

// Verify
$stmt = $pdo->query('SELECT id, username, email, role, is_active FROM users ORDER BY id');
foreach ($stmt->fetchAll() as $u) {
    echo $u['id'] . ' | ' . $u['username'] . ' | ' . $u['email'] . ' | ' . $u['role'] . ' | ' . ($u['is_active'] ?? 'N/A') . PHP_EOL;
}