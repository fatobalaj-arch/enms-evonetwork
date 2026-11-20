-- Retire the daily team/vehicle planning feature.
-- The three planning tables were verified empty before this migration.
-- Keep evo_teams and work_reports.team_id: they remain useful for grouping
-- existing work reports by team and are not daily scheduling/vehicle planning.

DROP FUNCTION IF EXISTS public.evo_save_daily_team_assignment(uuid, date, uuid[], uuid, uuid, text, uuid);
DROP TRIGGER IF EXISTS trg_evo_sync_report_team ON public.evo_team_daily_members;
DROP FUNCTION IF EXISTS public.evo_sync_report_team_from_daily_assignment();

DROP TABLE IF EXISTS public.evo_team_daily_members;
DROP TABLE IF EXISTS public.evo_team_daily_assignments;
DROP TABLE IF EXISTS public.evo_vehicles;
