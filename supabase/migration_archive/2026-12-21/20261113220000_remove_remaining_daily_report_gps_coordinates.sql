-- Remove the last remaining GPS coordinate storage table.
-- This table stored latitude/longitude for director daily reports and is not
-- required by worker reports, installation workflows, or daily report content.
begin;
drop table if exists public.evo_daily_report_locations;
commit;
