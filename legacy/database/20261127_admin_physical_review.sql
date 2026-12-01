-- Admin-assisted classification + physical handling workflow
-- Adds physical-handling tracking to classification_reviews and an
-- 'admin_classified' alert status. Original AI results stay untouched.

ALTER TABLE classification_reviews
    ADD COLUMN physical_status ENUM('pending_physical_inspection','physically_sorted','requires_further_inspection') NULL AFTER status,
    ADD COLUMN handled_by INT NULL AFTER physical_status,
    ADD COLUMN handled_at DATETIME NULL AFTER handled_by;

ALTER TABLE classification_reviews
    MODIFY status ENUM('needs_manual_inspection','confirmed','reclassified','unidentified','rejected','admin_classified') NOT NULL DEFAULT 'needs_manual_inspection';

ALTER TABLE alerts
    MODIFY status ENUM('open','acknowledged','resolved','admin_classified') NOT NULL DEFAULT 'open';
