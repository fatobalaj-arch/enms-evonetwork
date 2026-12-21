begin;
alter table public.work_reports drop constraint if exists work_reports_team_id_fkey;
alter table public.work_reports drop column if exists team_id;
drop table if exists public.evo_teams;
commit;