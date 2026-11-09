-- Remove EVO AI and GPS completely while preserving all core EVO workflows.
-- GPS location/consent records are intentionally removed; they are not needed
-- for authentication, worker reports, projects, positions, or push notifications.
begin;

-- Remove GPS-dependent policies and recreate equivalent role/ownership rules
-- without requiring worker location consent.
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects
  for select to authenticated
  using (status = 'active' or (select public.is_admin()));

drop policy if exists positions_read on public.work_positions;
create policy positions_read on public.work_positions
  for select to authenticated
  using (is_active is true or (select public.is_admin()));

drop policy if exists report_items_delete on public.work_report_items;
create policy report_items_delete on public.work_report_items
  for delete to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.work_reports r
      where r.id = work_report_items.report_id
        and r.worker_id = (select auth.uid())
        and r.status = 'pending'
    )
  );

drop policy if exists report_items_insert on public.work_report_items;
create policy report_items_insert on public.work_report_items
  for insert to authenticated
  with check (
    (select public.is_admin())
    or exists (
      select 1 from public.work_reports r
      where r.id = work_report_items.report_id
        and r.worker_id = (select auth.uid())
        and r.status = 'pending'
    )
  );

drop policy if exists report_items_read on public.work_report_items;
create policy report_items_read on public.work_report_items
  for select to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.work_reports r
      where r.id = work_report_items.report_id
        and r.worker_id = (select auth.uid())
    )
  );

drop policy if exists report_items_update on public.work_report_items;
create policy report_items_update on public.work_report_items
  for update to authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1 from public.work_reports r
      where r.id = work_report_items.report_id
        and r.worker_id = (select auth.uid())
        and r.status = 'pending'
    )
  )
  with check (
    (select public.is_admin())
    or exists (
      select 1 from public.work_reports r
      where r.id = work_report_items.report_id
        and r.worker_id = (select auth.uid())
        and r.status = 'pending'
    )
  );

drop policy if exists reports_insert on public.work_reports;
create policy reports_insert on public.work_reports
  for insert to authenticated
  with check (
    worker_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.is_active is true
    )
  );

drop policy if exists reports_read on public.work_reports;
create policy reports_read on public.work_reports
  for select to authenticated
  using (
    (select public.is_admin())
    or worker_id = (select auth.uid())
  );

drop policy if exists reports_update on public.work_reports;
create policy reports_update on public.work_reports
  for update to authenticated
  using (
    (select public.is_admin())
    or (worker_id = (select auth.uid()) and status = 'pending')
  )
  with check (
    (select public.is_admin())
    or (worker_id = (select auth.uid()) and status = 'pending')
  );

-- Remove the helper function only after all dependent policies are gone.
drop function if exists public.evo_has_gps_consent();

-- Remove GPS consent and coordinate records, not the profiles or work history.
drop table if exists public.evo_worker_locations;
drop table if exists public.evo_worker_location_consents;

commit;
