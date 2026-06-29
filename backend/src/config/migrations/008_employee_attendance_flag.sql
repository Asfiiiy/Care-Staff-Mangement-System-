-- ============================================================
-- 008: Opt-in attendance tracking per employee
-- ============================================================
-- Only staff that are explicitly "added to attendance" appear in /
-- are processed by the attendance sheets. Defaults to off.

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS attendance_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active;
