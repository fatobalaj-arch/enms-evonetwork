-- Index intelligence foreign keys and enforce non-billable material invariants.

create index if not exists evo_work_report_intelligence_contract_item_idx
  on public.evo_work_report_intelligence_items(contract_item_id);
create index if not exists evo_work_report_intelligence_created_by_idx
  on public.evo_work_report_intelligence_items(created_by);
create index if not exists evo_work_report_intelligence_position_idx
  on public.evo_work_report_intelligence_items(matched_position_id);
create index if not exists evo_work_report_intelligence_reviewed_by_idx
  on public.evo_work_report_intelligence_items(reviewed_by);

alter table public.evo_work_report_intelligence_items
  add constraint evo_work_report_intelligence_work_requires_price
  check (
    item_type <> 'work'
    or match_status = 'needs_review'
    or (
      matched_position_id is not null
      and contract_item_id is not null
      and unit_price_snapshot is not null
      and line_total is not null
    )
  );

alter table public.evo_work_report_intelligence_items
  add constraint evo_work_report_intelligence_material_never_billable
  check (
    item_type <> 'material'
    or (
      matched_position_id is null
      and contract_item_id is null
      and contract_item_code is null
      and unit_price_snapshot is null
      and line_total is null
    )
  );

alter table public.evo_work_report_intelligence_items
  add constraint evo_work_report_intelligence_unknown_requires_review
  check (item_type <> 'unknown' or match_status = 'needs_review');

revoke all on function public.evo_block_unresolved_report_intelligence() from public, anon, authenticated;
