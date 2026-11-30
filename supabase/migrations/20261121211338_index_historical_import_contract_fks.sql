-- Cover foreign-key lookups used by historical import reconciliation and contract history.
create index if not exists evo_historical_work_import_lines_contract_item_idx
  on public.evo_historical_work_import_lines (contract_item_id);

create index if not exists evo_historical_work_imports_contract_idx
  on public.evo_historical_work_imports (contract_id);

