-- Care Staff Rota: client Address + Postal Code on care_visits
SET @db := DATABASE();

SET @sql := IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'address'
  ),
  'SELECT 1',
  'ALTER TABLE care_visits ADD COLUMN address VARCHAR(255) NULL AFTER client_last_name'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'care_visits' AND COLUMN_NAME = 'postal_code'
  ),
  'SELECT 1',
  'ALTER TABLE care_visits ADD COLUMN postal_code VARCHAR(20) NULL AFTER address'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
