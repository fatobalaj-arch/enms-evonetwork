
create or replace view public.evo_admin_work_report_items
with (security_barrier = true, security_invoker = false)
as
select
  wi.id,
  wi.report_id,
  wi.position_id,
  wi.quantity,
  wi.unit,
  wi.description,
  wi.created_at,
  wi.unit_price,
  wi.contract_item_id
from public.work_report_items wi
where private.is_admin();

revoke all on table public.work_report_items from anon, authenticated, public;
grant select (
  id,
  report_id,
  position_id,
  quantity,
  unit,
  description,
  created_at
) on table public.work_report_items to authenticated;

revoke all on public.evo_admin_work_report_items from anon;
grant select on public.evo_admin_work_report_items to authenticated;
