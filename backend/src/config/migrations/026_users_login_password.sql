-- ============================================================
--  Migration 026: Store recoverable login password for admin edit
--  (bcrypt hash remains for auth; login_password is admin-visible)
-- ============================================================

ALTER TABLE users
  ADD COLUMN login_password VARCHAR(255) NULL
  AFTER password_hash;
