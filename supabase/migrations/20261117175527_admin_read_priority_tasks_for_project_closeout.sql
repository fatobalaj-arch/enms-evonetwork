
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='evo_priority_tasks'
      and policyname='evo_priority_tasks_admin_read'
  ) then
    create policy evo_priority_tasks_admin_read
      on public.evo_priority_tasks
      for select to authenticated
      using (public.is_admin());
  end if;
end $$;

