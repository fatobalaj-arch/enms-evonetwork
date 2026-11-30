revoke select on table public.work_report_items from authenticated;
grant select (id, report_id, position_id, quantity, unit, description, created_at, contract_item_id) on table public.work_report_items to authenticated;
