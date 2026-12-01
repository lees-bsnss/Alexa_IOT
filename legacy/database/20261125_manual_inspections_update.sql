-- Manual Inspections Workflow Update Migration
-- Run AFTER 20261117_capstone_features.sql
-- Updates classification_reviews table for new workflow

USE smart_waste_db;

-- Add corrected_waste_type column to track corrected category
ALTER TABLE classification_reviews 
ADD COLUMN corrected_waste_type ENUM('Paper','Plastic','Biodegradable') DEFAULT NULL 
AFTER predicted_waste_type;

-- Update status enum to include 'unidentified' and 'confirmed'
ALTER TABLE classification_reviews 
MODIFY COLUMN status ENUM(
    'needs_manual_inspection',
    'confirmed',
    'reclassified',
    'unidentified',
    'rejected'
) NOT NULL DEFAULT 'needs_manual_inspection';

-- Add index for corrected_waste_type
CREATE INDEX idx_review_corrected_type ON classification_reviews(corrected_waste_type);

-- Add index for status and reviewed_by for faster queries
CREATE INDEX idx_review_status_reviewed ON classification_reviews(status, reviewed_by);