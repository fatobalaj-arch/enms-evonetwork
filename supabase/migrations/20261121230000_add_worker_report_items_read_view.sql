-- Worker-safe report item reader. Base-table SELECT remains revoked;
-- the view exposes only the signed-in active worker's own report items.
create or replace view public.evo_worker_work_report_items
with (security_barrier = true)
as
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
where r.worker_id = auth.uid()
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'worker'
      and p.is_active is true
  );

revoke all on public.evo_worker_work_report_items from public, anon;
grant select on public.evo_worker_work_report_items to authenticated;
