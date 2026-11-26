-- Client First/Second/Short name fields for clients tab + import.

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='clients' AND COLUMN_NAME='client_short_name'),
    'SELECT 1',
    'ALTER TABLE clients ADD COLUMN client_short_name VARCHAR(100) NULL AFTER client_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE clients
   SET client_short_name = client_name
 WHERE client_short_name IS NULL
   AND client_name IS NOT NULL
   AND client_name <> ''
   AND LENGTH(client_name) <= 20;
