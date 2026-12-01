<?php
// config/database.php - Single DB connection (PDO), dili spaghetti
$DB_HOST = 'localhost';
$DB_NAME = 'smart_waste_db';
$DB_USER = 'root';
$DB_PASS = ''; // XAMPP default blank

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
    );
} catch (PDOException $e) {
    http_response_code(500);
    die(json_encode(['error' => 'DB connection failed: ' . $e->getMessage()]));
}
