create index if not exists evo_gpon_expansion_records_created_by_idx on public.evo_gpon_expansion_records(created_by);
create index if not exists evo_gpon_finalizations_finalized_by_idx on public.evo_gpon_finalizations(finalized_by);
create index if not exists evo_gpon_report_events_actor_id_idx on public.evo_gpon_report_events(actor_id);
create index if not exists evo_gpon_report_items_position_id_idx on public.evo_gpon_report_items(position_id);
create index if not exists evo_gpon_reports_reviewed_by_idx on public.evo_gpon_reports(reviewed_by);
create index if not exists evo_gpon_reports_submitted_by_idx on public.evo_gpon_reports(submitted_by);
create index if not exists project_position_prices_updated_by_idx on public.project_position_prices(updated_by);
create index if not exists project_positions_source_catalog_id_idx on public.project_positions(source_catalog_id);
create index if not exists project_work_entries_project_position_id_idx on public.project_work_entries(project_position_id);

drop policy if exists project_positions_admin_write on public.project_positions;
create policy project_positions_admin_insert on public.project_positions for insert to authenticated with check ((select public.is_admin()));
create policy project_positions_admin_update on public.project_positions for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy project_positions_admin_delete on public.project_positions for delete to authenticated using ((select public.is_admin()));

drop policy if exists project_work_entries_read on public.project_work_entries;
create policy project_work_entries_read on public.project_work_entries for select to authenticated using ((select public.is_admin()) or worker_id = (select auth.uid()));

drop policy if exists project_work_entries_worker_insert on public.project_work_entries;
create policy project_work_entries_worker_insert on public.project_work_entries for insert to authenticated with check (
 worker_id = (select auth.uid())
 and exists (
  select 1 from public.projects p
  join public.project_positions pp on pp.project_id=p.id
  where p.id=project_work_entries.project_id
   and p.status='active'
   and pp.id=project_work_entries.project_position_id
   and pp.is_active=true
 )
 and exists (
  select 1 from public.profiles pr
  where pr.id=(select auth.uid()) and pr.is_active is true
 )
);
