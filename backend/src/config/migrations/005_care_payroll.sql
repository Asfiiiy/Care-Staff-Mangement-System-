-- ============================================================
-- 005: Care management + payroll data model
-- Models the real Lets Care All workflow:
--   carers (employees) visit clients -> care_visits (hours)
--   -> payslips per pay period (hours * rate + travel - deductions)
-- MariaDB 10.1.9 compatible (no JSON type; IF NOT EXISTS on ADD COLUMN).
-- ============================================================

-- --- Extend employees with payroll / PAYE fields ------------
ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS employee_no         VARCHAR(30)  NULL AFTER employee_id,
  ADD COLUMN IF NOT EXISTS utr                 VARCHAR(30)  NULL AFTER ni_number,
  ADD COLUMN IF NOT EXISTS tax_code            VARCHAR(20)  NULL AFTER utr,
  ADD COLUMN IF NOT EXISTS ni_table            VARCHAR(5)   NULL AFTER tax_code,
  ADD COLUMN IF NOT EXISTS travel_rate         DECIMAL(8,2) NOT NULL DEFAULT 0.20 AFTER hourly_rate,
  ADD COLUMN IF NOT EXISTS address             VARCHAR(255) NULL AFTER department,
  ADD COLUMN IF NOT EXISTS payment_method      VARCHAR(50)  NOT NULL DEFAULT 'Bank Transfer',
  ADD COLUMN IF NOT EXISTS bank_account_name   VARCHAR(120) NULL,
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(30)  NULL,
  ADD COLUMN IF NOT EXISTS sort_code           VARCHAR(15)  NULL;

-- --- Clients (people receiving care) ------------------------
CREATE TABLE IF NOT EXISTS clients (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  client_id   VARCHAR(20) NOT NULL UNIQUE,            -- CLI-YYYY-NNNN
  first_name  VARCHAR(100) NOT NULL,
  last_name   VARCHAR(100) NOT NULL DEFAULT '-',
  address     VARCHAR(255) NULL,
  phone       VARCHAR(30) NULL,
  notes       TEXT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_clients_last_name (last_name)
) ENGINE=InnoDB;

-- --- Care visits (the rota: one row per visit) --------------
CREATE TABLE IF NOT EXISTS care_visits (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  import_id   INT NULL,
  employee_id VARCHAR(20) NULL,                        -- carer
  carer_name  VARCHAR(150) NULL,
  client_id   VARCHAR(20) NULL,
  client_name VARCHAR(150) NULL,
  visit_date  DATE NULL,
  week_label  VARCHAR(30) NULL,
  start_time  TIME NULL,
  end_time    TIME NULL,
  minutes     INT NULL,
  hours       DECIMAL(6,2) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_visit_emp (employee_id),
  INDEX idx_visit_client (client_id),
  INDEX idx_visit_date (visit_date),
  INDEX idx_visit_import (import_id),
  CONSTRAINT fk_visit_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_visit_employee FOREIGN KEY (employee_id)
    REFERENCES employees (employee_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_visit_client FOREIGN KEY (client_id)
    REFERENCES clients (client_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- --- Pay periods (typically 4 weeks) ------------------------
CREATE TABLE IF NOT EXISTS pay_periods (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,                    -- "Period 4 - 19/06/2026 to 16/07/2026"
  period_no  INT NULL,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  status     ENUM('open','processed','paid') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_period (start_date, end_date)
) ENGINE=InnoDB;

-- --- Payslips (per carer per period) ------------------------
CREATE TABLE IF NOT EXISTS payslips (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  payslip_no         VARCHAR(30) NOT NULL UNIQUE,      -- PS-YYYY-NNNN
  period_id          INT NULL,
  employee_id        VARCHAR(20) NOT NULL,
  employee_name      VARCHAR(150) NULL,
  period_start       DATE NULL,
  period_end         DATE NULL,
  total_hours        DECIMAL(8,2)  NOT NULL DEFAULT 0,
  hourly_rate        DECIMAL(8,2)  NOT NULL DEFAULT 0,
  gross_pay          DECIMAL(10,2) NOT NULL DEFAULT 0,
  travel_rate        DECIMAL(8,2)  NOT NULL DEFAULT 0,
  travel_cost        DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_payments     DECIMAL(10,2) NOT NULL DEFAULT 0,
  income_tax         DECIMAL(10,2) NOT NULL DEFAULT 0,
  national_insurance DECIMAL(10,2) NOT NULL DEFAULT 0,
  other_deductions   DECIMAL(10,2) NOT NULL DEFAULT 0,
  total_deductions   DECIMAL(10,2) NOT NULL DEFAULT 0,
  net_pay            DECIMAL(10,2) NOT NULL DEFAULT 0,
  visit_count        INT NOT NULL DEFAULT 0,
  status             ENUM('draft','approved','paid') NOT NULL DEFAULT 'draft',
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_payslip_emp (employee_id),
  INDEX idx_payslip_period (period_id),
  CONSTRAINT fk_payslip_period FOREIGN KEY (period_id)
    REFERENCES pay_periods (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_payslip_employee FOREIGN KEY (employee_id)
    REFERENCES employees (employee_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- --- Company settings (single row: payslip header + rates) --
CREATE TABLE IF NOT EXISTS company_settings (
  id                  INT PRIMARY KEY,
  company_name        VARCHAR(150) NOT NULL DEFAULT 'Lets Care All Ltd',
  address             VARCHAR(255) NULL,
  phone               VARCHAR(50) NULL,
  email               VARCHAR(150) NULL,
  default_hourly_rate DECIMAL(8,2) NOT NULL DEFAULT 14.80,
  default_travel_rate DECIMAL(8,2) NOT NULL DEFAULT 0.20,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO company_settings (id, company_name, address, phone, email)
VALUES (1, 'Lets Care All Ltd',
        'Fairlawn First Floor Office, High Street London UB1 3HB',
        '+44 (0) 20 3802 4114', 'info@letscareall.org.uk');
