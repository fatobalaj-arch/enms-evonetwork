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

do $$
declare
 t text;
 tables text[] := array[
  'projects','work_positions','work_reports','work_report_items','profiles',
  'evo_priority_tasks','evo_priority_task_updates','evo_installations','evo_installation_batches',
  'evo_gpon_reports','evo_gpon_report_items','evo_gpon_expansion_records',
  'evo_contracts','evo_contract_items','evo_contract_settings','evo_project_finance',
  'evo_intervention_finance','evo_intervention_finance_items',
  'evo_intervention_expense_reports','evo_intervention_expense_report_items'
 ];
begin
 if not exists(select 1 from pg_publication where pubname='supabase_realtime') then
  raise exception 'Publication supabase_realtime does not exist';
 end if;
 foreach t in array tables loop
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end $$;
