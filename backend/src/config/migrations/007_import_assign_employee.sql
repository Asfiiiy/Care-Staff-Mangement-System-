-- ============================================================
-- 007: Assign an import (rota) to a specific carer
-- ============================================================
-- When importing a Care Visits (rota) sheet the admin can pick one
-- carer; every visit row in that file is then linked to them and
-- shows up on that carer's "My Visits" dashboard.

ALTER TABLE sheet_imports
  ADD COLUMN IF NOT EXISTS assign_employee_id VARCHAR(20) NULL AFTER module;
