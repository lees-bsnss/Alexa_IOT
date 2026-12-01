<?php
require_once 'C:/xampp/htdocs/Capstone2026/legacy/config/database.php';
$stmt = $pdo->query('DESCRIBE classification_reviews');
foreach ($stmt->fetchAll() as $row) {
    echo $row['Field'] . ' | ' . $row['Type'] . ' | ' . $row['Null'] . ' | ' . $row['Key'] . ' | ' . $row['Default'] . PHP_EOL;
}