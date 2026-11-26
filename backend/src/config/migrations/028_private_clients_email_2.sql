-- ============================================================
--  Migration 028: Optional Email 2 on private clients
-- ============================================================

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db
        AND TABLE_NAME = 'private_clients'
        AND COLUMN_NAME = 'email_2'
    ),
    'SELECT 1',
    'ALTER TABLE private_clients
       ADD COLUMN email_2 VARCHAR(150) NULL
       AFTER email'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
