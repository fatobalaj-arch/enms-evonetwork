-- Expose salary settings to authenticated admins through RLS and index the audit actor FK.
begin;
grant select on public.evo_worker_salary_settings to authenticated;
create index if not exists evo_worker_salary_settings_created_by_idx
  on public.evo_worker_salary_settings (created_by);
commit;