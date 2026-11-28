-- Restore least-privilege worker report-item reads after the 2026-11-21
-- table-grant alignment migration re-granted broad SELECT on work_report_items.
-- Workers may read report details but never contract prices or contract links.
revoke select on table public.work_report_items
  from anon, authenticated, public;

revoke select (unit_price, contract_item_id)
  on table public.work_report_items
  from anon, authenticated, public;

grant select (
  id,
  report_id,
  position_id,
  quantity,
  unit,
  description,
  created_at
) on table public.work_report_items to authenticated;
