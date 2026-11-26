-- ============================================================
--  Migration 025: Demo booking leads
-- ============================================================

CREATE TABLE IF NOT EXISTS demo_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NULL,
  company VARCHAR(255) NULL,
  job_title VARCHAR(100) NULL,
  country VARCHAR(100) NULL,
  message TEXT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  slug VARCHAR(50) NULL,
  accounts_created TINYINT(1) NOT NULL DEFAULT 0,
  approved_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  rejected_at TIMESTAMP NULL,
  rejection_reason TEXT NULL,
  ip_address VARCHAR(50) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_demo_leads_email (email),
  INDEX idx_demo_leads_status (status),
  INDEX idx_demo_leads_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
