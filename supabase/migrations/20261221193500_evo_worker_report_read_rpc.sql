begin;

-- Authenticated workers intentionally have no direct SELECT privilege on work_reports.
-- Expose only their own non-financial report rows through a checked SECURITY DEFINER feed.
create or replace function private.evo_worker_list_work_reports()
returns setof public.work_reports
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_worker_id uuid := (select auth.uid());
begin
  if v_worker_id is null or not exists (
    select 1
    from public.profiles p
    where p.id = v_worker_id
      and p.role = 'worker'
      and p.is_active is true
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select r.*
    from public.work_reports r
    where r.worker_id = v_worker_id
    order by r.created_at desc, r.id asc;
end;
$function$;

revoke all on function private.evo_worker_list_work_reports() from public;
revoke all on function private.evo_worker_list_work_reports() from anon;
grant execute on function private.evo_worker_list_work_reports() to authenticated;

create or replace view public.evo_worker_work_reports
with (security_barrier = true, security_invoker = true)
as
select
  id,
  worker_id,
  project_id,
  report_date,
  description,
  status,
  review_note,
  created_at,
  client_submission_id,
  source_intervention_task_id
from private.evo_worker_list_work_reports();

grant select on table public.evo_worker_work_reports to authenticated;
revoke all on table public.evo_worker_work_reports from anon;

commit;
