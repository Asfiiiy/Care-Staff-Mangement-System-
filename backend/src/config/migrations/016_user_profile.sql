-- User profile picture for Settings page.

SET @db = DATABASE();

SET @sql = IF(
    EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='profile_picture'),
    'SELECT 1',
    'ALTER TABLE users ADD COLUMN profile_picture VARCHAR(255) NULL AFTER email'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
