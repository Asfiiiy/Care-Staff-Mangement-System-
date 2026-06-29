-- ============================================================
-- 009: Employer NIC on payslips (for Year-To-Date totals)
-- ============================================================
-- Employer National Insurance is a company cost (not deducted from
-- the employee) but is shown in the payslip's YTD column.

ALTER TABLE payslips
  ADD COLUMN IF NOT EXISTS employer_ni DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER national_insurance;
