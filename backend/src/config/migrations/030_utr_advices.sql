-- ============================================================
--  Migration 030: UTR Remittance Advice
-- ============================================================

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS utr_enabled TINYINT(1) NOT NULL DEFAULT 0
  AFTER attendance_enabled;

CREATE TABLE IF NOT EXISTS utr_advices (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  advice_no       VARCHAR(40) NOT NULL,
  employee_id     VARCHAR(20) NOT NULL,
  employee_name   VARCHAR(150) NOT NULL,
  utr_number      VARCHAR(40) NULL,
  period_label    VARCHAR(80) NULL,
  period_start    DATE NULL,
  period_end      DATE NULL,
  advice_date     DATE NOT NULL,
  travel_rate     DECIMAL(10,4) NOT NULL DEFAULT 0.20,
  travel_hours    DECIMAL(10,2) NOT NULL DEFAULT 0,
  travel_amount   DECIMAL(12,2) NOT NULL DEFAULT 0,
  lines_subtotal  DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount    DECIMAL(12,2) NOT NULL DEFAULT 0,
  note            TEXT NULL,
  status          ENUM('draft','saved') NOT NULL DEFAULT 'saved',
  created_by      INT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_utr_advice_no (advice_no),
  rota_period_id  INT NULL,
  KEY idx_utr_employee (employee_id),
  KEY idx_utr_period (period_start, period_end),
  KEY idx_utr_date (advice_date),
  KEY idx_utr_rota_period (rota_period_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS utr_advice_lines (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  advice_id          INT NOT NULL,
  sort_order         INT NOT NULL DEFAULT 0,
  client_number      VARCHAR(80) NULL,
  address_postcode   VARCHAR(80) NULL,
  hours              DECIMAL(10,2) NOT NULL DEFAULT 0,
  rate               DECIMAL(10,2) NOT NULL DEFAULT 0,
  amount             DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_utr_line_advice
    FOREIGN KEY (advice_id) REFERENCES utr_advices(id) ON DELETE CASCADE,
  KEY idx_utr_lines_advice (advice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
