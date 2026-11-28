create or replace view public.evo_worker_gpon_report_items
with (security_barrier = true, security_invoker = false)
as
select
  i.id,
  i.report_id,
  i.position_id,
  i.position_code,
  i.position_name,
  i.category,
  i.unit,
  i.quantity,
  i.approved_quantity,
  i.note,
  i.created_at,
  i.offered_quantity,
  i.source_report_item_id
from public.evo_gpon_report_items i
join public.evo_gpon_reports r on r.id = i.report_id
where r.submitted_by = (select auth.uid());

revoke all on public.evo_worker_gpon_report_items from anon;
grant select on public.evo_worker_gpon_report_items to authenticated;
