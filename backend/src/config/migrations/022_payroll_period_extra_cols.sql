-- ============================================================
--  Migration 022: Payroll Period extra identity columns
-- ============================================================

ALTER TABLE payroll_period_rows
  ADD COLUMN employee_no VARCHAR(50) NULL AFTER employee_name;

ALTER TABLE payroll_period_rows
  ADD COLUMN pay_date DATE NULL AFTER employee_no;

ALTER TABLE payroll_period_rows
  ADD COLUMN ni_number VARCHAR(40) NULL AFTER tax_code;

ALTER TABLE payroll_period_rows
  ADD COLUMN ni_table VARCHAR(20) NULL AFTER ni_number;

ALTER TABLE payroll_period_rows
  ADD COLUMN address TEXT NULL AFTER ni_table;
