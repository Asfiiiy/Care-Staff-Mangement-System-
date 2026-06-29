-- ============================================================
-- 010: Recalculate visit minutes/hours from start & end times
-- ============================================================
-- Earlier rota imports stored the sheet's "hours" column verbatim, which was
-- actually the duration in MINUTES (e.g. a 45-minute visit saved as hours=45).
-- The start/end times are reliable, so derive the real duration from them.
-- Overnight shifts wrap past midnight via the +86400 / MOD trick.

UPDATE care_visits
SET minutes = MOD(TIME_TO_SEC(end_time) - TIME_TO_SEC(start_time) + 86400, 86400) / 60,
    hours   = ROUND(MOD(TIME_TO_SEC(end_time) - TIME_TO_SEC(start_time) + 86400, 86400) / 3600, 2)
WHERE start_time IS NOT NULL AND end_time IS NOT NULL;
