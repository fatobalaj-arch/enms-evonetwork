alter table public.project_positions add column if not exists unit_price numeric(14,4) check(unit_price is null or unit_price>=0);
alter table public.evo_gpon_report_items add column if not exists offered_quantity numeric(14,3) check(offered_quantity is null or offered_quantity>=0);
alter table public.evo_gpon_finalization_items add column if not exists offered_quantity numeric(14,3) check(offered_quantity is null or offered_quantity>=0);
