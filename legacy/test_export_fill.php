<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
require_once 'C:/xampp/htdocs/Capstone2026/legacy/lib/Auth.php';

// Simulate authenticated user
$_SESSION['logged_in'] = true;
$_SESSION['user_id'] = 1;
$_SESSION['role'] = 'admin';

$_GET['from'] = '2024-01-01';
$_GET['to'] = '2024-12-31';

ob_start();
require_once 'C:/xampp/htdocs/Capstone2026/legacy/api/export_fill_history.php';
$output = ob_get_clean();
echo "Export Fill History Test:\n";
echo "Output length: " . strlen($output) . " bytes\n";
echo "First 500 chars:\n" . substr($output, 0, 500) . "\n";