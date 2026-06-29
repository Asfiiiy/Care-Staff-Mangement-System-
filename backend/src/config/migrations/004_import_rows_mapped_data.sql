-- Store the applied column mapping result per row so dynamic / custom
-- field mappings persist and remain reviewable (especially for the
-- Custom module, which has no typed target table).
ALTER TABLE import_rows
  ADD COLUMN IF NOT EXISTS mapped_data LONGTEXT NULL AFTER raw_data;
