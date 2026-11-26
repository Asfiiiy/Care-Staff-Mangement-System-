-- Client billing fields + client invoices for email delivery.

SET @db := DATABASE();

-- Widen client_id for external IDs from sheets.
SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='client_id' AND CHARACTER_MAXIMUM_LENGTH >= 50),
    'SELECT 1',
    'ALTER TABLE clients MODIFY client_id VARCHAR(50) NOT NULL'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='client_name'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN client_name VARCHAR(200) NULL AFTER client_id'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='our_ref'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN our_ref VARCHAR(100) NULL AFTER last_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='type_of_care'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN type_of_care VARCHAR(120) NULL AFTER our_ref'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='our_rate'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN our_rate DECIMAL(8,2) NULL AFTER type_of_care'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='bill_to'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN bill_to VARCHAR(255) NULL AFTER our_rate'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='email'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN email VARCHAR(150) NULL AFTER bill_to'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='email_2'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN email_2 VARCHAR(150) NULL AFTER email'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE clients
   SET client_name = TRIM(CONCAT(first_name, ' ', NULLIF(last_name, '-')))
 WHERE client_name IS NULL OR client_name = '';

CREATE TABLE IF NOT EXISTS client_invoices (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  invoice_no      VARCHAR(30) NOT NULL UNIQUE,
  client_id       VARCHAR(50) NOT NULL,
  rota_period_id  INT NULL,
  period_name     VARCHAR(120) NULL,
  period_start    DATE NULL,
  period_end      DATE NULL,
  total_hours     DECIMAL(10,2) NOT NULL DEFAULT 0,
  our_rate        DECIMAL(8,2) NOT NULL DEFAULT 0,
  amount          DECIMAL(10,2) NOT NULL DEFAULT 0,
  status          ENUM('draft','sent') NOT NULL DEFAULT 'draft',
  sent_at         TIMESTAMP NULL,
  sent_to         VARCHAR(255) NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inv_client (client_id),
  INDEX idx_inv_period (rota_period_id),
  CONSTRAINT fk_inv_client FOREIGN KEY (client_id)
    REFERENCES clients (client_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
