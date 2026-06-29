-- ============================================================
--  Migration 003: attendance + payroll records (full schema)
--  Run: cd backend && node src/config/migrations/run.js 003_attendance_payroll.sql
--
--  Drops the earlier lightweight versions (created empty by
--  003_import_processing.sql) and recreates them with FKs,
--  unique constraints and the full column set.
-- ============================================================

DROP TABLE IF EXISTS attendance_records;
DROP TABLE IF EXISTS payroll_records;

-- ------------------------------------------------------------
-- attendance_records
-- ------------------------------------------------------------
CREATE TABLE attendance_records (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  import_id     INT NULL,
  employee_id   VARCHAR(20) NULL,        -- EMP-YYYY-NNNN (NULL until matched)
  employee_name VARCHAR(150) NULL,       -- raw name from sheet, before matching
  date          DATE NULL,
  day_of_week   VARCHAR(15) NULL,
  status        ENUM('P','A','H','SL','OFF') NOT NULL DEFAULT 'P',
                                          -- P=Present, A=Absent, H=Holiday, SL=Sick Leave, OFF=Day Off
  notes         TEXT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY no_duplicate (employee_id, date),
  INDEX idx_att_import (import_id),
  INDEX idx_att_date (date),
  CONSTRAINT fk_att_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_att_employee FOREIGN KEY (employee_id)
    REFERENCES employees (employee_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- payroll_records
-- ------------------------------------------------------------
CREATE TABLE payroll_records (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  import_id        INT NULL,
  employee_id      VARCHAR(20) NULL,
  employee_name    VARCHAR(150) NULL,
  period_start     DATE NULL,
  period_end       DATE NULL,
  total_hours      DECIMAL(8,2) NULL,
  hourly_rate      DECIMAL(8,2) NULL,
  gross_pay        DECIMAL(10,2) NULL,
  travel_allowance DECIMAL(8,2) NOT NULL DEFAULT 0,
  deductions       DECIMAL(8,2) NOT NULL DEFAULT 0,
  net_pay          DECIMAL(10,2) NULL,
  tax_code         VARCHAR(20) NULL,
  ni_number        VARCHAR(20) NULL,
  payment_method   VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
  status           ENUM('draft','approved','paid') NOT NULL DEFAULT 'draft',
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pay_import (import_id),
  INDEX idx_pay_employee_id (employee_id),
  CONSTRAINT fk_pay_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_pay_employee FOREIGN KEY (employee_id)
    REFERENCES employees (employee_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
