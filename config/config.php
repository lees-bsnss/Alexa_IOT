<?php
// config/config.php
// Website and database configuration for ESP32 integration

// --- Website settings ---
define('SITE_URL', 'http://localhost/Capstone2026');
define('API_KEY', 'esp32_secret_key_2026'); // Shared secret between ESP32 and website

// --- Database settings ---
define('DB_HOST', 'localhost');
define('DB_PORT', '3306');
define('DB_NAME', 'smart_waste_db');
define('DB_USER', 'root');
define('DB_PASS', '');

// --- ESP32 settings ---
define('ESP32_USER_AGENT', 'ESP32-HTTP-Client');
?>
