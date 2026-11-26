-- ============================================================
--  Migration 029: Optional Email 3 on private clients (e.g. company copy)
-- ============================================================

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db
        AND TABLE_NAME = 'private_clients'
        AND COLUMN_NAME = 'email_3'
    ),
    'SELECT 1',
    'ALTER TABLE private_clients
       ADD COLUMN email_3 VARCHAR(150) NULL
       AFTER email_2'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
