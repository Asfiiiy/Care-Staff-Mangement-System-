-- Payroll Period: Week column from sheet (e.g. week number)
ALTER TABLE payroll_period_rows
  ADD COLUMN week VARCHAR(20) NULL AFTER employer_nic;
