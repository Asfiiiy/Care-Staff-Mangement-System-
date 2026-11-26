-- ============================================================
--  Migration 020: Payroll Period (imported payroll sheet rows)
--  Run: cd backend && node src/config/migrations/run.js 020_payroll_period.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS payroll_period_rows (
  id                      INT AUTO_INCREMENT PRIMARY KEY,
  import_id               INT NULL,
  employee_id             VARCHAR(20) NULL,
  employee_name           VARCHAR(150) NULL,
  tax_code                VARCHAR(40) NULL,
  total_payments          DECIMAL(12,2) NULL,
  basic_pay               DECIMAL(12,2) NULL,
  total_hourly_pay        DECIMAL(12,2) NULL,
  total_hours             DECIMAL(10,2) NULL,
  total_additions         DECIMAL(12,2) NULL,
  total_employee_pension  DECIMAL(12,2) NULL,
  employee_nic            DECIMAL(12,2) NULL,
  tax_deducted            DECIMAL(12,2) NULL,
  net_pay                 DECIMAL(12,2) NULL,
  employer_nic            DECIMAL(12,2) NULL,
  total_employer_pension  DECIMAL(12,2) NULL,
  period_start            DATE NULL,
  period_end              DATE NULL,
  is_active               TINYINT(1) NOT NULL DEFAULT 1,
  created_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_ppr_import (import_id),
  INDEX idx_ppr_employee (employee_id),
  INDEX idx_ppr_active (is_active),
  CONSTRAINT fk_ppr_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_ppr_employee FOREIGN KEY (employee_id)
    REFERENCES employees (employee_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
