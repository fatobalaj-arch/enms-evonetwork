revoke select on table public.evo_gpon_report_items from authenticated;
grant select (
  id, report_id, position_id, position_code, position_name, category, unit,
  quantity, approved_quantity, note, created_at, offered_quantity,
  source_report_item_id, contract_item_id
) on table public.evo_gpon_report_items to authenticated;
