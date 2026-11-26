-- Unlink care visits where client_id no longer matches the person on the visit row.
-- Run: cd backend && node src/config/migrations/run.js 017_fix_client_visit_links.sql

UPDATE care_visits cv
JOIN clients c ON c.client_id = cv.client_id
SET cv.client_id = NULL
WHERE cv.client_id IS NOT NULL
  AND NOT (
    (
      c.first_name IS NOT NULL AND c.first_name != '' AND c.first_name != 'Unknown'
      AND c.last_name IS NOT NULL AND c.last_name != '' AND c.last_name != '-'
      AND LOWER(TRIM(IFNULL(cv.client_first_name, ''))) = LOWER(TRIM(c.first_name))
      AND LOWER(TRIM(IFNULL(cv.client_last_name, ''))) = LOWER(TRIM(c.last_name))
    )
    OR LOWER(TRIM(IFNULL(cv.client_name, ''))) = LOWER(TRIM(IFNULL(c.client_name, '')))
    OR (
      c.client_short_name IS NOT NULL AND c.client_short_name != ''
      AND LOWER(TRIM(IFNULL(cv.client_name, ''))) = LOWER(TRIM(c.client_short_name))
    )
  );

-- Remove invoice generated from mismatched visit data (Hamish / Sally case).
DELETE FROM client_invoices
WHERE client_id = 'LCA000119'
  AND period_start = '2026-07-01'
  AND period_end = '2026-07-07';
