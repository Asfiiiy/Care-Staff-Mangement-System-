-- Rota sheet columns for care_visits.
-- Safe to re-run: skips columns that already exist.

SET @db := DATABASE();

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'carer_first_name'
    ),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN carer_first_name VARCHAR(100) NULL AFTER carer_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'carer_last_name'
    ),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN carer_last_name VARCHAR(100) NULL AFTER carer_first_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'client_first_name'
    ),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN client_first_name VARCHAR(100) NULL AFTER client_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'client_last_name'
    ),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN client_last_name VARCHAR(100) NULL AFTER client_first_name'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    EXISTS(
      SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'time_slot'
    ),
    'SELECT 1',
    'ALTER TABLE care_visits ADD COLUMN time_slot VARCHAR(50) NULL AFTER week_label'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE care_visits
   SET carer_first_name = SUBSTRING_INDEX(TRIM(carer_name), ' ', 1),
       carer_last_name = CASE
         WHEN TRIM(carer_name) LIKE '% %'
           THEN TRIM(SUBSTRING(TRIM(carer_name), LOCATE(' ', TRIM(carer_name)) + 1))
         ELSE NULL
       END
 WHERE carer_name IS NOT NULL
   AND carer_name <> ''
   AND carer_first_name IS NULL;

UPDATE care_visits
   SET client_first_name = SUBSTRING_INDEX(TRIM(client_name), ' ', 1),
       client_last_name = CASE
         WHEN TRIM(client_name) LIKE '% %'
           THEN TRIM(SUBSTRING(TRIM(client_name), LOCATE(' ', TRIM(client_name)) + 1))
         ELSE NULL
       END
 WHERE client_name IS NOT NULL
   AND client_name <> ''
   AND client_first_name IS NULL;
