-- ============================================================
--  Migration 023: Payslip snapshot fields from Payroll Period
-- ============================================================

ALTER TABLE payslips
  ADD COLUMN employee_no VARCHAR(50) NULL AFTER employee_name;

ALTER TABLE payslips
  ADD COLUMN pay_date DATE NULL AFTER tax_code;

ALTER TABLE payslips
  ADD COLUMN ni_number VARCHAR(40) NULL AFTER pay_date;

ALTER TABLE payslips
  ADD COLUMN ni_table VARCHAR(20) NULL AFTER ni_number;

ALTER TABLE payslips
  ADD COLUMN address TEXT NULL AFTER ni_table;
