
create index if not exists idx_evo_priority_task_events_actor_id on public.evo_priority_task_events(actor_id);
create index if not exists idx_evo_priority_task_events_worker_id on public.evo_priority_task_events(worker_id);
create index if not exists idx_evo_materials_created_by on public.evo_materials(created_by);
create index if not exists idx_evo_material_movements_created_by on public.evo_material_movements(created_by);
create index if not exists idx_evo_gis_assets_created_by on public.evo_gis_assets(created_by);
create index if not exists idx_evo_gis_change_requests_asset_id on public.evo_gis_change_requests(asset_id);
create index if not exists idx_evo_gis_change_requests_reviewed_by on public.evo_gis_change_requests(reviewed_by);
