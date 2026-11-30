
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='evo_installation_batches'
      and policyname='evo_installation_batches_admin_read'
  ) then
    create policy evo_installation_batches_admin_read
      on public.evo_installation_batches
      for select to authenticated
      using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='evo_installations'
      and policyname='evo_installations_admin_read'
  ) then
    create policy evo_installations_admin_read
      on public.evo_installations
      for select to authenticated
      using (public.is_admin());
  end if;
end $$;

