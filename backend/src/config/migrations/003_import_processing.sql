-- ============================================================
--  Migration 003: import processing support
--  - adds stored_path to sheet_imports (path of uploaded file on disk)
--  Run: cd backend && node src/config/migrations/run.js 003_import_processing.sql
--
--  Note: attendance_records / payroll_records are defined in
--  003_attendance_payroll.sql (full schema with FKs + constraints).
-- ============================================================

ALTER TABLE sheet_imports
  ADD COLUMN IF NOT EXISTS stored_path VARCHAR(255) NULL AFTER original_filename;
