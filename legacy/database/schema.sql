-- =============================================
-- Smart Waste Monitoring System - Database Schema
-- DB: smart_waste_db
-- Run: phpMyAdmin > Import > schema.sql
-- =============================================
CREATE DATABASE IF NOT EXISTS smart_waste_db CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE smart_waste_db;

CREATE TABLE IF NOT EXISTS bins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  waste_type ENUM('Paper','Plastic','Biodegradable') NOT NULL UNIQUE,
  fill_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  distance_cm DECIMAL(6,2) DEFAULT NULL,
  bin_height_cm DECIMAL(6,2) NOT NULL DEFAULT 60.00,
  status ENUM('Empty','Normal','Half','Almost Full','Full') NOT NULL DEFAULT 'Empty',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS detection_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  waste_type VARCHAR(30) NOT NULL,
  confidence DECIMAL(5,2) NOT NULL,
  action_taken VARCHAR(50) NOT NULL,
  gate_angle INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_created (created_at)
);

CREATE TABLE IF NOT EXISTS system_commands (
  id INT AUTO_INCREMENT PRIMARY KEY,
  waste_type ENUM('Paper','Plastic','Biodegradable') NOT NULL,
  confidence DECIMAL(5,2) NOT NULL,
  gate_angle INT NOT NULL,
  status ENUM('pending','processing','done') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_status (status)
);

CREATE TABLE IF NOT EXISTS fill_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bin_id INT NOT NULL,
  fill_percent DECIMAL(5,2) NOT NULL,
  distance_cm DECIMAL(6,2) DEFAULT NULL,
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE CASCADE,
  INDEX idx_bin_time (bin_id, recorded_at)
);

CREATE TABLE IF NOT EXISTS system_status (
  id INT AUTO_INCREMENT PRIMARY KEY,
  device VARCHAR(30) NOT NULL UNIQUE,
  ip VARCHAR(45) DEFAULT NULL,
  last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  info VARCHAR(255) DEFAULT NULL
);

-- =============================================
-- Users table for Register/Login system
-- =============================================
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin','operator','maintenance') NOT NULL DEFAULT 'operator',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_username (username),
  INDEX idx_email (email)
);

INSERT INTO users (username, email, password_hash, role) VALUES
('admin', 'admin@smartwaste.local', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin'),
('operator', 'operator@smartwaste.local', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'operator')
ON DUPLICATE KEY UPDATE username=VALUES(username);

INSERT INTO bins (name, waste_type, bin_height_cm) VALUES
('Bin 1 - Paper', 'Paper', 60.00),
('Bin 2 - Plastic', 'Plastic', 60.00),
('Bin 3 - Biodegradable', 'Biodegradable', 60.00)
ON DUPLICATE KEY UPDATE name=VALUES(name);

