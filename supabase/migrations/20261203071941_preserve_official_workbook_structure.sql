alter table public.evo_historical_work_import_lines
  add column if not exists estimated_quantity numeric;

alter table public.evo_historical_work_import_lines
  add column if not exists section_title text;
