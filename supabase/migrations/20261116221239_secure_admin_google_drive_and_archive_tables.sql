-- Restrict sensitive integration tokens and archived payroll/work data to active admins.
drop policy if exists evo_google_drive_connections_admin_all on public.evo_google_drive_connections;
create policy evo_google_drive_connections_admin_all on public.evo_google_drive_connections
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists evo_google_drive_sync_state_admin_all on public.evo_google_drive_sync_state;
create policy evo_google_drive_sync_state_admin_all on public.evo_google_drive_sync_state
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists work_reports_archive_admin_read on public.work_reports_archive;
create policy work_reports_archive_admin_read on public.work_reports_archive
for select to authenticated
using (public.is_admin());

drop policy if exists work_reports_archive_admin_insert on public.work_reports_archive;
create policy work_reports_archive_admin_insert on public.work_reports_archive
for insert to authenticated
with check (public.is_admin());

drop policy if exists work_reports_archive_admin_delete on public.work_reports_archive;
create policy work_reports_archive_admin_delete on public.work_reports_archive
for delete to authenticated
using (public.is_admin());

-- push_reminder_runs intentionally remains service-role only; no authenticated policy.
;
