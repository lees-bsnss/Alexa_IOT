-- Persist detection media + raw model output para sa tanan outcomes
-- (automatic sorting, low-confidence review, unclassified waste alert).
ALTER TABLE detection_logs
    ADD COLUMN image_path VARCHAR(255) NULL AFTER gate_angle,
    ADD COLUMN model_output TEXT NULL AFTER image_path;
