-- Private clients: separate from normal clients table.
-- Description is for invoices later and is NOT populated from sheet upload.

CREATE TABLE IF NOT EXISTS private_clients (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  private_client_id VARCHAR(50) NOT NULL,
  first_name VARCHAR(100) NULL,
  last_name VARCHAR(100) NULL,
  client_short_name VARCHAR(100) NULL,
  our_ref VARCHAR(100) NULL,
  address TEXT NULL,
  invoice_no VARCHAR(100) NULL,
  type_of_care VARCHAR(120) NULL,
  our_rate DECIMAL(8,2) NULL,
  bill_to VARCHAR(255) NULL,
  email VARCHAR(150) NULL,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_private_client_id (private_client_id),
  KEY idx_private_clients_active (is_active),
  KEY idx_private_clients_invoice_no (invoice_no),
  KEY idx_private_clients_our_ref (our_ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
