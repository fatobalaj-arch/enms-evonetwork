-- Secure EVO reporting views with invoker permissions and existing row-level rules.
-- The two underlying item tables had no authenticated SELECT grant, so the filtered views
-- were relying on SECURITY DEFINER. Grant read access only; RLS remains the row boundary.
grant select on table public.work_report_items to authenticated;
grant select on table public.evo_gpon_report_items to authenticated;

-- The worker project-entry view is intentionally limited to the active worker's own rows.
drop policy if exists project_work_entries_worker_select on public.project_work_entries;
create policy project_work_entries_worker_select
on public.project_work_entries
for select
to authenticated
using (
  worker_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles pr
    where pr.id = (select auth.uid())
      and pr.role = 'worker'
      and pr.is_active is true
  )
);

-- Preserve the explicit filters in each view, while applying caller grants and base-table RLS.
alter view public.evo_worker_work_reports set (security_invoker = true);
alter view public.evo_worker_project_work_entries set (security_invoker = true);
alter view public.evo_admin_work_report_items set (security_invoker = true);
alter view public.evo_worker_gpon_report_items set (security_invoker = true);
alter view public.evo_admin_gpon_report_items set (security_invoker = true);