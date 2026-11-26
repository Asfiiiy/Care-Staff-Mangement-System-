-- ============================================================
--  Migration 027: Track how many times a P Invoice email was sent
-- ============================================================

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db
        AND TABLE_NAME = 'private_invoices'
        AND COLUMN_NAME = 'email_sent_count'
    ),
    'SELECT 1',
    'ALTER TABLE private_invoices
       ADD COLUMN email_sent_count INT UNSIGNED NOT NULL DEFAULT 0
       AFTER sent_to'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Existing invoices that were already emailed at least once.
UPDATE private_invoices
   SET email_sent_count = 1
 WHERE sent_at IS NOT NULL
   AND email_sent_count = 0;
