-- Supplemental, non-destructive support for Chapter 4 user management.
-- Import after schema.sql and 20261117_capstone_features.sql.
USE smart_waste_db;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER role,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at,
  ADD INDEX IF NOT EXISTS idx_users_active (is_active, role);
