-- Supplemental migration for the existing smart_waste_db schema.
-- Import this AFTER schema.sql. It only adds records required by the capstone.
USE smart_waste_db;

-- The original enum used "Almost Full". Retain it for historical rows while
-- allowing the research-required operational value emitted by update_fill.php.
ALTER TABLE bins MODIFY status ENUM('Empty','Normal','Half','Almost Full','Near Full','Full') NOT NULL DEFAULT 'Empty';

CREATE TABLE IF NOT EXISTS classification_reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  detection_log_id INT NOT NULL UNIQUE,
  image_path VARCHAR(255) DEFAULT NULL,
  predicted_waste_type ENUM('Paper','Plastic','Biodegradable') DEFAULT NULL,
  confidence DECIMAL(5,2) NOT NULL,
  status ENUM('needs_manual_inspection','reclassified','approved','rejected') NOT NULL DEFAULT 'needs_manual_inspection',
  reviewed_by INT DEFAULT NULL,
  reviewed_at DATETIME DEFAULT NULL,
  resolution_note TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (detection_log_id) REFERENCES detection_logs(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_review_status (status, created_at)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  alert_type VARCHAR(50) NOT NULL,
  description VARCHAR(500) NOT NULL,
  bin_id INT DEFAULT NULL,
  detection_log_id INT DEFAULT NULL,
  priority ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  status ENUM('open','acknowledged','resolved') NOT NULL DEFAULT 'open',
  acknowledged_by INT DEFAULT NULL,
  acknowledged_at DATETIME DEFAULT NULL,
  resolved_by INT DEFAULT NULL,
  resolved_at DATETIME DEFAULT NULL,
  resolution_note TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE SET NULL,
  FOREIGN KEY (detection_log_id) REFERENCES detection_logs(id) ON DELETE SET NULL,
  FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_alert_status (status, created_at),
  INDEX idx_alert_bin (bin_id, status)
);

CREATE TABLE IF NOT EXISTS maintenance_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  activity_type VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  related_alert_id INT DEFAULT NULL,
  related_review_id INT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (related_alert_id) REFERENCES alerts(id) ON DELETE SET NULL,
  FOREIGN KEY (related_review_id) REFERENCES classification_reviews(id) ON DELETE SET NULL,
  INDEX idx_maintenance_time (created_at)
);

CREATE TABLE IF NOT EXISTS priority_score_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bin_id INT NOT NULL,
  fill_level DECIMAL(5,2) NOT NULL,
  historical_trend_score DECIMAL(5,2) NOT NULL,
  priority_score DECIMAL(5,2) NOT NULL,
  recommendation VARCHAR(80) NOT NULL,
  trend_status ENUM('calculated','insufficient_history') NOT NULL,
  calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE CASCADE,
  INDEX idx_priority_bin_time (bin_id, calculated_at)
);

CREATE TABLE IF NOT EXISTS collection_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bin_id INT NOT NULL,
  collected_by INT DEFAULT NULL,
  collected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  note TEXT DEFAULT NULL,
  FOREIGN KEY (bin_id) REFERENCES bins(id) ON DELETE CASCADE,
  FOREIGN KEY (collected_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_collection_bin_time (bin_id, collected_at)
);
