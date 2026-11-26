-- Invoice template settings + editable invoice fields.

CREATE TABLE IF NOT EXISTS invoice_template_settings (
  id                  INT PRIMARY KEY,
  company_name        VARCHAR(150) NOT NULL DEFAULT 'Lets Care All',
  address             VARCHAR(255) NULL DEFAULT 'First Floor Office No1, Fairlawn, High Street, Southall UB1 3HB',
  phone               VARCHAR(50) NULL DEFAULT '+44 (0) 20 3802 4114',
  email               VARCHAR(150) NULL DEFAULT 'info@letscareall.org.uk',
  website             VARCHAR(150) NULL DEFAULT 'https://letscareall.org.uk/',
  registration_text   TEXT NULL,
  bank_name           VARCHAR(100) NULL DEFAULT 'Santander',
  account_name        VARCHAR(150) NULL DEFAULT 'Lets Care All Ltd.',
  account_number      VARCHAR(30) NULL DEFAULT '08450708',
  sort_code           VARCHAR(20) NULL DEFAULT '09-01-29',
  payment_method      VARCHAR(100) NULL DEFAULT 'Bank Transfer',
  due_date_text       VARCHAR(100) NULL DEFAULT 'Friday this Week',
  payment_ref_text    VARCHAR(150) NULL DEFAULT 'Your Invoice Number',
  invoice_prefix      VARCHAR(20) NOT NULL DEFAULT 'LCAPC',
  next_invoice_number INT NOT NULL DEFAULT 129278,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO invoice_template_settings (id, company_name, registration_text)
VALUES (
  1,
  'Lets Care All',
  'Lets Care All is a limited company registered in England and Wales with registered number: 10468582.'
);

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='client_invoices' AND COLUMN_NAME='invoice_date'),
    'SELECT 1',
    'ALTER TABLE client_invoices ADD COLUMN invoice_date DATE NULL AFTER invoice_no'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='client_invoices' AND COLUMN_NAME='description'),
    'SELECT 1',
    'ALTER TABLE client_invoices ADD COLUMN description TEXT NULL AFTER period_end'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='client_invoices' AND COLUMN_NAME='due_date_text'),
    'SELECT 1',
    'ALTER TABLE client_invoices ADD COLUMN due_date_text VARCHAR(100) NULL AFTER description'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
