-- ============================================================
--  CarePulse - MySQL schema
--  Engine: InnoDB | Charset: utf8mb4
--
--  Usage:
--    mysql -u root -p < src/config/schema.sql
--  (creates the database, tables, indexes and seed data)
-- ============================================================

CREATE DATABASE IF NOT EXISTS carepulse
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE carepulse;

SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 2. roles  (created before users/permissions due to FKs)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(80) NOT NULL UNIQUE,
  description TEXT NULL,
  is_system   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_roles_name (name)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 1. users
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  employee_id   VARCHAR(20) NOT NULL UNIQUE,            -- EMP-YYYY-NNNN
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_id       INT NULL,
  linked_employee_id VARCHAR(20) NULL,                  -- carer this login represents
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role_id (role_id),
  INDEX idx_users_email (email),
  INDEX idx_users_is_active (is_active),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id)
    REFERENCES roles (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 3. permissions  (one row per role + module)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS permissions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  role_id    INT NOT NULL,
  module     VARCHAR(80) NOT NULL,                      -- e.g. 'employees', 'payroll'
  can_read   BOOLEAN NOT NULL DEFAULT FALSE,
  can_create BOOLEAN NOT NULL DEFAULT FALSE,
  can_update BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY uniq_role_module (role_id, module),
  INDEX idx_permissions_role_id (role_id),
  INDEX idx_permissions_module (module),
  CONSTRAINT fk_permissions_role FOREIGN KEY (role_id)
    REFERENCES roles (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 4. employees  (HR records; `role` here is the job title)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(20) NOT NULL UNIQUE,              -- EMP-YYYY-NNNN
  employee_no VARCHAR(30) NULL,                         -- payroll ref e.g. A093
  first_name  VARCHAR(100) NOT NULL,
  last_name   VARCHAR(100) NOT NULL,
  email       VARCHAR(150) NULL,
  phone       VARCHAR(30) NULL,
  ni_number   VARCHAR(20) NULL,
  utr         VARCHAR(30) NULL,                         -- self-employed tax ref
  tax_code    VARCHAR(20) NULL,
  ni_table    VARCHAR(5) NULL,
  role        VARCHAR(100) NULL,                        -- job role / title
  department  VARCHAR(100) NULL,
  address     VARCHAR(255) NULL,
  start_date  DATE NULL,
  hourly_rate DECIMAL(8,2) NULL,
  travel_rate DECIMAL(8,2) NOT NULL DEFAULT 0.20,
  payment_method      VARCHAR(50) NOT NULL DEFAULT 'Bank Transfer',
  bank_account_name   VARCHAR(120) NULL,
  bank_account_number VARCHAR(30) NULL,
  sort_code           VARCHAR(15) NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  attendance_enabled TINYINT(1) NOT NULL DEFAULT 0,        -- opt-in to attendance tracking
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_employees_email (email),
  INDEX idx_employees_department (department),
  INDEX idx_employees_is_active (is_active),
  INDEX idx_employees_last_name (last_name)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 5. refresh_tokens
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  token      TEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_refresh_user_id (user_id),
  INDEX idx_refresh_expires_at (expires_at),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 6. audit_log
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NULL,
  action     VARCHAR(100) NOT NULL,
  module     VARCHAR(80) NOT NULL,
  record_id  INT NULL,
  -- JSON stored as LONGTEXT for MariaDB < 10.2 (XAMPP) compatibility.
  old_data   LONGTEXT NULL,
  new_data   LONGTEXT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_user_id (user_id),
  INDEX idx_audit_module (module),
  INDEX idx_audit_record_id (record_id),
  INDEX idx_audit_created_at (created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 7. sheet_imports  (uploaded spreadsheet/file import jobs)
--    JSON columns are LONGTEXT for MariaDB < 10.2 compatibility.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sheet_imports (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  import_id         VARCHAR(30) NOT NULL UNIQUE,          -- IMP-YYYY-NNNN
  original_filename VARCHAR(255) NULL,
  stored_path       VARCHAR(255) NULL,                    -- path of uploaded file on disk
  file_type         ENUM('xlsx','xls','csv','docx','pdf') NULL,
  module            VARCHAR(80) NULL,
  assign_employee_id VARCHAR(20) NULL,                     -- rota imports: link every row to this carer
  sheet_name        VARCHAR(100) NULL,
  total_rows        INT NOT NULL DEFAULT 0,
  imported_rows     INT NOT NULL DEFAULT 0,
  failed_rows       INT NOT NULL DEFAULT 0,
  status            ENUM('pending','mapping','processing','done','failed') NOT NULL DEFAULT 'pending',
  column_mapping    LONGTEXT NULL,
  uploaded_by       INT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sheet_imports_status (status),
  INDEX idx_sheet_imports_module (module),
  INDEX idx_sheet_imports_uploaded_by (uploaded_by),
  CONSTRAINT fk_sheet_imports_user FOREIGN KEY (uploaded_by)
    REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 8. import_rows  (individual rows of an import job)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS import_rows (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  import_id     INT NOT NULL,
  `row_number`  INT NULL,
  raw_data      LONGTEXT NULL,
  mapped_data   LONGTEXT NULL,
  status        ENUM('pending','success','failed') NOT NULL DEFAULT 'pending',
  error_message TEXT NULL,
  employee_id   VARCHAR(20) NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_import_rows_import_id (import_id),
  INDEX idx_import_rows_status (status),
  INDEX idx_import_rows_employee_id (employee_id),
  CONSTRAINT fk_import_rows_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 9. table_relationships  (declared relationships between tables)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS table_relationships (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  source_table      VARCHAR(100) NOT NULL,
  source_column     VARCHAR(100) NOT NULL,
  target_table      VARCHAR(100) NOT NULL,
  target_column     VARCHAR(100) NOT NULL,
  relationship_type ENUM('one_to_one','one_to_many','many_to_many') NOT NULL,
  description       VARCHAR(255) NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_table_rel_source (source_table),
  INDEX idx_table_rel_target (target_table)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 10. dynamic_tables  (user-defined table definitions)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dynamic_tables (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  table_key      VARCHAR(80) NOT NULL UNIQUE,
  display_name   VARCHAR(100) NULL,
  description    TEXT NULL,
  columns_schema LONGTEXT NULL,
  created_by     INT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dynamic_tables_created_by (created_by),
  CONSTRAINT fk_dynamic_tables_user FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 11. attendance_records  (target of processed attendance imports)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_records (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  import_id     INT NULL,
  employee_id   VARCHAR(20) NULL,        -- EMP-YYYY-NNNN (NULL until matched)
  employee_name VARCHAR(150) NULL,       -- raw name from sheet, before matching
  date          DATE NULL,
  day_of_week   VARCHAR(15) NULL,
  status        ENUM('P','A','H','SL','OFF') NOT NULL DEFAULT 'P',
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
-- 12. payroll_records  (target of processed payroll imports)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payroll_records (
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

-- ------------------------------------------------------------
-- 13. clients  (people receiving care)
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
-- 14. care_visits  (the rota: one row per visit)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS care_visits (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  import_id   INT NULL,
  employee_id VARCHAR(20) NULL,                        -- carer
  carer_name  VARCHAR(150) NULL,
  carer_first_name  VARCHAR(100) NULL,
  carer_last_name   VARCHAR(100) NULL,
  client_id   VARCHAR(20) NULL,
  client_name VARCHAR(150) NULL,
  client_first_name VARCHAR(100) NULL,
  client_last_name  VARCHAR(100) NULL,
  visit_date  DATE NULL,
  week_label  VARCHAR(30) NULL,                        -- Period from rota sheet
  time_slot   VARCHAR(50) NULL,                        -- Time label from rota sheet
  start_time  TIME NULL,
  end_time    TIME NULL,
  minutes     INT NULL,
  hours       DECIMAL(6,2) NULL,                      -- Call Time/HR
  status      ENUM('scheduled','completed','absent','cancelled') NOT NULL DEFAULT 'scheduled',
  completed_at TIMESTAMP NULL,
  completed_by INT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_visit_emp (employee_id),
  INDEX idx_visit_status (status),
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

-- ------------------------------------------------------------
-- 15. pay_periods  (typically 4 weeks)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pay_periods (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(120) NOT NULL,
  period_no  INT NULL,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  status     ENUM('open','processed','paid') NOT NULL DEFAULT 'open',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_period (start_date, end_date)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- 16. payslips  (per carer per pay period)
-- ------------------------------------------------------------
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
  employer_ni        DECIMAL(10,2) NOT NULL DEFAULT 0,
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

-- ------------------------------------------------------------
-- 17. company_settings  (single row: payslip header + rates)
-- ------------------------------------------------------------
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

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
--  SEED DATA
-- ============================================================

-- 1) Admin role (system role, cannot be deleted)
INSERT INTO roles (name, description, is_system)
VALUES ('Admin', 'Full system access. System role and cannot be deleted.', TRUE)
ON DUPLICATE KEY UPDATE description = VALUES(description), is_system = VALUES(is_system);

-- Shared role assigned to all carer logins created from the Employees page.
INSERT INTO roles (name, description, is_system)
VALUES ('Employee', 'Care staff login (shared role)', FALSE)
ON DUPLICATE KEY UPDATE description = VALUES(description);

SET @admin_role_id = (SELECT id FROM roles WHERE name = 'Admin' LIMIT 1);

-- 2) Full permissions for the Admin role across all modules
INSERT INTO permissions (role_id, module, can_read, can_create, can_update, can_delete)
VALUES
  (@admin_role_id, 'employees',  TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'clients',    TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'visits',     TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'payroll',    TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'attendance', TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'import',     TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'roles',      TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'users',      TRUE, TRUE, TRUE, TRUE),
  (@admin_role_id, 'audit_log',  TRUE, TRUE, TRUE, TRUE)
ON DUPLICATE KEY UPDATE
  can_read = VALUES(can_read), can_create = VALUES(can_create),
  can_update = VALUES(can_update), can_delete = VALUES(can_delete);

-- 3) Default admin user
--    email:    admin@carepulse.local
--    password: Admin@1234   (bcrypt hash below)
INSERT INTO users (employee_id, name, email, password_hash, role_id, is_active)
VALUES (
  'EMP-2026-0001',
  'System Administrator',
  'admin@carepulse.local',
  '$2a$10$ZHYunw68idqxQIp4kxCifek5Sxqgoc9q98EDtGDcYCmzppiaLM7Om',
  @admin_role_id,
  TRUE
)
ON DUPLICATE KEY UPDATE
  name = VALUES(name), role_id = VALUES(role_id), is_active = VALUES(is_active);
