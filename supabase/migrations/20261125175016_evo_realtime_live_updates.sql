-- EVO realtime refresh: publish only RLS-protected tables and mirror worker-visible data.
-- Workers receive only the same active/published/owned rows already returned by the server API.

drop policy if exists evo_priority_tasks_worker_read on public.evo_priority_tasks;
create policy evo_priority_tasks_worker_read
on public.evo_priority_tasks for select to authenticated
using (
 exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='worker' and p.is_active is true)
 and (is_active is true or claimed_by=auth.uid())
);

drop policy if exists evo_priority_task_updates_read on public.evo_priority_task_updates;
create policy evo_priority_task_updates_read
on public.evo_priority_task_updates for select to authenticated
using (
 private.is_admin()
 or (worker_id=auth.uid() and exists (
   select 1 from public.profiles p where p.id=auth.uid() and p.role='worker' and p.is_active is true
 ))
);

drop policy if exists evo_installations_worker_read on public.evo_installations;
create policy evo_installations_worker_read
on public.evo_installations for select to authenticated
using (
 published_at is not null
 and (status='available' or claimed_by=auth.uid())
 and exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='worker' and p.is_active is true)
);

drop policy if exists evo_installation_batches_worker_read on public.evo_installation_batches;
create policy evo_installation_batches_worker_read
on public.evo_installation_batches for select to authenticated
using (
 is_published is true
 and exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='worker' and p.is_active is true)
);

-- Realtime needs SELECT policies for the rows visible to each role.
-- These are read-only policies; all writes continue through existing authorized APIs/RPCs.
drop policy if exists work_report_items_realtime_read on public.work_report_items;
create policy work_report_items_realtime_read on public.work_report_items
for select to authenticated using (
 private.is_admin() or exists (
  select 1 from public.work_reports r where r.id=report_id and r.worker_id=auth.uid()
 )
);

drop policy if exists evo_gpon_reports_realtime_read on public.evo_gpon_reports;
create policy evo_gpon_reports_realtime_read on public.evo_gpon_reports
for select to authenticated using (private.is_admin() or submitted_by=auth.uid());

drop policy if exists evo_gpon_report_items_realtime_read on public.evo_gpon_report_items;
create policy evo_gpon_report_items_realtime_read on public.evo_gpon_report_items
for select to authenticated using (
 private.is_admin() or exists (
  select 1 from public.evo_gpon_reports r where r.id=report_id and r.submitted_by=auth.uid()
 )
);

drop policy if exists evo_gpon_expansion_records_realtime_read on public.evo_gpon_expansion_records;
create policy evo_gpon_expansion_records_realtime_read on public.evo_gpon_expansion_records
for select to authenticated using (private.is_admin() or created_by=auth.uid());

drop policy if exists evo_contracts_admin_realtime_read on public.evo_contracts;
create policy evo_contracts_admin_realtime_read on public.evo_contracts
for select to authenticated using (private.is_admin());

drop policy if exists evo_contract_items_admin_realtime_read on public.evo_contract_items;
create policy evo_contract_items_admin_realtime_read on public.evo_contract_items
for select to authenticated using (private.is_admin());

drop policy if exists evo_contract_settings_admin_realtime_read on public.evo_contract_settings;
create policy evo_contract_settings_admin_realtime_read on public.evo_contract_settings
for select to authenticated using (private.is_admin());

drop policy if exists evo_project_finance_admin_realtime_read on public.evo_project_finance;
create policy evo_project_finance_admin_realtime_read on public.evo_project_finance
for select to authenticated using (private.is_admin());

drop policy if exists evo_intervention_finance_admin_realtime_read on public.evo_intervention_finance;
create policy evo_intervention_finance_admin_realtime_read on public.evo_intervention_finance
for select to authenticated using (private.is_admin());

drop policy if exists evo_intervention_finance_items_admin_realtime_read on public.evo_intervention_finance_items;
create policy evo_intervention_finance_items_admin_realtime_read on public.evo_intervention_finance_items
for select to authenticated using (private.is_admin());

drop policy if exists evo_intervention_expense_reports_realtime_read on public.evo_intervention_expense_reports;
create policy evo_intervention_expense_reports_realtime_read on public.evo_intervention_expense_reports
for select to authenticated using (private.is_admin() or worker_id=auth.uid());

drop policy if exists evo_intervention_expense_report_items_realtime_read on public.evo_intervention_expense_report_items;
create policy evo_intervention_expense_report_items_realtime_read on public.evo_intervention_expense_report_items
for select to authenticated using (
 private.is_admin() or exists (
  select 1 from public.evo_intervention_expense_reports r where r.id=report_id and r.worker_id=auth.uid()
 )
);

drop policy if exists evo_historical_work_imports_admin_realtime_read on public.evo_historical_work_imports;
create policy evo_historical_work_imports_admin_realtime_read on public.evo_historical_work_imports
for select to authenticated using (private.is_admin());

drop policy if exists evo_historical_work_import_lines_admin_realtime_read on public.evo_historical_work_import_lines;
create policy evo_historical_work_import_lines_admin_realtime_read on public.evo_historical_work_import_lines
for select to authenticated using (private.is_admin());

-- Preflight confirmed all tables exist and are not yet in the publication.
alter publication supabase_realtime add table public.projects;
alter publication supabase_realtime add table public.work_positions;
alter publication supabase_realtime add table public.work_reports;
alter publication supabase_realtime add table public.work_report_items;
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.evo_priority_tasks;
alter publication supabase_realtime add table public.evo_priority_task_updates;
alter publication supabase_realtime add table public.evo_installations;
alter publication supabase_realtime add table public.evo_installation_batches;
alter publication supabase_realtime add table public.evo_gpon_reports;
alter publication supabase_realtime add table public.evo_gpon_report_items;
alter publication supabase_realtime add table public.evo_gpon_expansion_records;
alter publication supabase_realtime add table public.evo_contracts;
alter publication supabase_realtime add table public.evo_contract_items;
alter publication supabase_realtime add table public.evo_contract_settings;
alter publication supabase_realtime add table public.evo_project_finance;
alter publication supabase_realtime add table public.evo_intervention_finance;
alter publication supabase_realtime add table public.evo_intervention_finance_items;
alter publication supabase_realtime add table public.evo_intervention_expense_reports;
alter publication supabase_realtime add table public.evo_intervention_expense_report_items;
alter publication supabase_realtime add table public.evo_historical_work_imports;
alter publication supabase_realtime add table public.evo_historical_work_import_lines;

