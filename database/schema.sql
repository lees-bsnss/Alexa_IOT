-- database/schema.sql
-- Run this in phpMyAdmin or MySQL command line to create the database and table

CREATE DATABASE IF NOT EXISTS capstone_esp32 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE capstone_esp32;

CREATE TABLE IF NOT EXISTS esp32_data (
    id INT AUTO_INCREMENT PRIMARY KEY,
    device_id VARCHAR(50) NOT NULL,
    temperature DECIMAL(5,2) DEFAULT NULL,
    humidity DECIMAL(5,2) DEFAULT NULL,
    pressure DECIMAL(6,2) DEFAULT NULL,
    rssi INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_device_created (device_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Sample insert for testing
-- INSERT INTO esp32_data (device_id, temperature, humidity, pressure, rssi) VALUES ('ESP32_DEV_01', 24.5, 60.2, 1013.25, -45);
