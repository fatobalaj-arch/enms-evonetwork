begin;
create or replace view public.evo_worker_work_reports
with (security_barrier = true, security_invoker = false)
as
select
  r.id,
  r.worker_id,
  r.project_id,
  r.report_date,
  r.description,
  r.status,
  r.review_note,
  r.created_at,
  r.client_submission_id,
  r.source_intervention_task_id
from public.work_reports r
where r.worker_id = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'worker' and p.is_active = true
  );

create or replace view public.evo_worker_project_work_entries
with (security_barrier = true, security_invoker = false)
as
select
  e.id,
  e.project_id,
  e.project_position_id,
  e.worker_id,
  e.work_date,
  e.quantity,
  e.location,
  e.note,
  e.created_at,
  e.source_report_item_id
from public.project_work_entries e
where e.worker_id = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'worker' and p.is_active = true
  );

grant select on table public.evo_worker_work_reports to authenticated;
grant select on table public.evo_worker_project_work_entries to authenticated;
revoke all on table public.evo_worker_work_reports from anon;
revoke all on table public.evo_worker_project_work_entries from anon;
commit;
