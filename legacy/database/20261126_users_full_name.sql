-- Supplemental migration: display name for staff accounts (User Management).
USE smart_waste_db;

ALTER TABLE users ADD COLUMN full_name VARCHAR(150) NULL AFTER username;
