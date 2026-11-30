-- Keep the worker item reader behind an explicitly scoped private function.
-- The public view is SECURITY INVOKER; only this function bypasses base-table RLS,
-- and it returns rows owned by the active authenticated worker only.
create or replace function private.evo_worker_list_work_report_items()
returns table (
  id uuid,
  report_id uuid,
  position_id uuid,
  quantity numeric,
  unit text,
  description text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    i.report_id,
    i.position_id,
    i.quantity,
    i.unit,
    i.description,
    i.created_at
  from public.work_report_items i
  join public.work_reports r on r.id = i.report_id
  where r.worker_id = (select auth.uid())
    and exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'worker'
        and p.is_active is true
    );
$$;

revoke all on function private.evo_worker_list_work_report_items() from public, anon;
grant execute on function private.evo_worker_list_work_report_items() to authenticated;

create or replace view public.evo_worker_work_report_items
with (security_barrier = true, security_invoker = true)
as
select id, report_id, position_id, quantity::numeric(12,2) as quantity, unit, description, created_at
from private.evo_worker_list_work_report_items();

revoke all on public.evo_worker_work_report_items from public, anon;
grant select on public.evo_worker_work_report_items to authenticated;

