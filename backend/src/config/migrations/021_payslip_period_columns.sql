-- ============================================================
--  Migration 021: Payslip columns for Payroll Period generate
-- ============================================================

ALTER TABLE payslips
  ADD COLUMN basic_pay DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER gross_pay;

ALTER TABLE payslips
  ADD COLUMN total_hourly_pay DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER basic_pay;

ALTER TABLE payslips
  ADD COLUMN total_additions DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER total_hourly_pay;

ALTER TABLE payslips
  ADD COLUMN employee_pension DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER national_insurance;

ALTER TABLE payslips
  ADD COLUMN employer_pension DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER employer_ni;

ALTER TABLE payslips
  ADD COLUMN tax_code VARCHAR(40) NULL AFTER employee_name;

ALTER TABLE payslips
  ADD COLUMN source_import_id INT NULL AFTER visit_count;
