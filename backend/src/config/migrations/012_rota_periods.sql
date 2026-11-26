-- Rota period calendar + visit versioning (active/archive + change tracking).

SET @db := DATABASE();

-- rota_periods
CREATE TABLE IF NOT EXISTS rota_periods (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  period_no   INT NOT NULL,
  name        VARCHAR(60) NOT NULL,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rota_period_no (period_no)
) ENGINE=InnoDB;

-- care_visits: link to period + active flag + diff metadata
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='care_visits' AND COLUMN_NAME='rota_period_id'),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN rota_period_id INT NULL AFTER import_id'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='care_visits' AND COLUMN_NAME='is_active'),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER hours'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='care_visits' AND COLUMN_NAME='change_status'),
    'SELECT 1',
    "ALTER TABLE care_visits ADD COLUMN change_status ENUM('unchanged','modified','added','removed') NULL AFTER is_active"
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='care_visits' AND COLUMN_NAME='changed_fields'),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN changed_fields JSON NULL AFTER change_status'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- sheet_imports: selected rota period on upload
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='sheet_imports' AND COLUMN_NAME='rota_period_id'),
    'SELECT 1',
    'ALTER TABLE sheet_imports ADD COLUMN rota_period_id INT NULL AFTER module'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Seed 2026–2027 rota periods (idempotent).
INSERT INTO rota_periods (period_no, name, start_date, end_date) VALUES
  (1,  'Period 1',  '2026-03-27', '2026-04-23'),
  (2,  'Period 2',  '2026-04-24', '2026-05-21'),
  (3,  'Period 3',  '2026-05-22', '2026-06-18'),
  (4,  'Period 4',  '2026-06-19', '2026-07-16'),
  (5,  'Period 5',  '2026-07-17', '2026-08-13'),
  (6,  'Period 6',  '2026-08-14', '2026-09-10'),
  (7,  'Period 7',  '2026-09-11', '2026-10-08'),
  (8,  'Period 8',  '2026-10-09', '2026-11-05'),
  (9,  'Period 9',  '2026-11-06', '2026-12-03'),
  (10, 'Period 10', '2026-12-04', '2026-12-31'),
  (11, 'Period 11', '2027-01-01', '2027-01-28'),
  (12, 'Period 12', '2027-01-29', '2027-02-25'),
  (13, 'Period 13', '2027-02-26', '2027-03-25')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  start_date = VALUES(start_date),
  end_date = VALUES(end_date);
