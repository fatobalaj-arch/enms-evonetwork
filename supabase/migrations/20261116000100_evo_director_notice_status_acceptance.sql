alter table public.evo_director_daily_report_status
  drop constraint if exists evo_director_daily_report_status_status_check;

alter table public.evo_director_daily_report_status
  add constraint evo_director_daily_report_status_status_check
  check (status = any (array['pending'::text, 'accepted'::text, 'completed'::text]));
