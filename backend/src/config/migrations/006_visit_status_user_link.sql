-- ============================================================
-- 006: Visit completion workflow + carer login linkage
-- ============================================================

-- --- Care visit status (scheduled -> completed / absent) ----
ALTER TABLE care_visits
  ADD COLUMN IF NOT EXISTS status ENUM('scheduled','completed','absent','cancelled')
        NOT NULL DEFAULT 'scheduled' AFTER hours,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP NULL AFTER status,
  ADD COLUMN IF NOT EXISTS completed_by INT NULL AFTER completed_at;

-- --- Link a login (users) to a carer (employees) ------------
-- users.employee_id stays the login id (USR-YYYY-NNNN); this new
-- column points at the carer record so a carer only sees their visits.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS linked_employee_id VARCHAR(20) NULL AFTER role_id;
