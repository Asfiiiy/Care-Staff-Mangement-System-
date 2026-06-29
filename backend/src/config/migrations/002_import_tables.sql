-- ============================================================
--  Migration 002: import / dynamic table support
--  Run: cd backend && node src/config/migrations/run.js 002_import_tables.sql
--
--  Note: JSON columns are declared as LONGTEXT for MariaDB < 10.2
--  (XAMPP) compatibility. On MariaDB, JSON is an alias for LONGTEXT.
-- ============================================================

-- ------------------------------------------------------------
-- sheet_imports
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sheet_imports (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  import_id         VARCHAR(30) NOT NULL UNIQUE,          -- IMP-YYYY-NNNN
  original_filename VARCHAR(255) NULL,
  file_type         ENUM('xlsx','xls','csv','docx','pdf') NULL,
  module            VARCHAR(80) NULL,                     -- attendance, payroll, employees, custom
  sheet_name        VARCHAR(100) NULL,
  total_rows        INT NOT NULL DEFAULT 0,
  imported_rows     INT NOT NULL DEFAULT 0,
  failed_rows       INT NOT NULL DEFAULT 0,
  status            ENUM('pending','mapping','processing','done','failed') NOT NULL DEFAULT 'pending',
  column_mapping    LONGTEXT NULL,                        -- JSON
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
-- import_rows
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS import_rows (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  import_id     INT NOT NULL,                             -- FK -> sheet_imports.id
  `row_number`  INT NULL,
  raw_data      LONGTEXT NULL,                            -- JSON (original row key:value)
  status        ENUM('pending','success','failed') NOT NULL DEFAULT 'pending',
  error_message TEXT NULL,
  employee_id   VARCHAR(20) NULL,                         -- EMP-YYYY-NNNN if linked
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_import_rows_import_id (import_id),
  INDEX idx_import_rows_status (status),
  INDEX idx_import_rows_employee_id (employee_id),
  CONSTRAINT fk_import_rows_import FOREIGN KEY (import_id)
    REFERENCES sheet_imports (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- table_relationships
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
-- dynamic_tables
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dynamic_tables (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  table_key      VARCHAR(80) NOT NULL UNIQUE,             -- snake_case table name prefix
  display_name   VARCHAR(100) NULL,
  description    TEXT NULL,
  columns_schema LONGTEXT NULL,                           -- JSON [{name,type,required,options}]
  created_by     INT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dynamic_tables_created_by (created_by),
  CONSTRAINT fk_dynamic_tables_user FOREIGN KEY (created_by)
    REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
