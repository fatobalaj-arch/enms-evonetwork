-- Consolidate permissive SELECT policies after the invoker-RLS hardening.
drop policy if exists evo_contract_settings_admin_read on public.evo_contract_settings;

drop policy if exists project_work_entries_worker_select on public.project_work_entries;
drop policy if exists project_work_entries_read on public.project_work_entries;
create policy project_work_entries_read
on public.project_work_entries
for select
to authenticated
using (
  (select private.is_admin())
  or (
    worker_id = (select auth.uid())
    and exists (
      select 1 from public.profiles pr
      where pr.id = (select auth.uid())
        and pr.role = 'worker'
        and pr.is_active is true
    )
  )
);
