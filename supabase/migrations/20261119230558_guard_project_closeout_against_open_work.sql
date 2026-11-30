begin;
create or replace function public.evo_project_closeout_guard()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.status in ('completed','archived') and old.status not in ('completed','archived') then
    if exists (
      select 1
      from public.evo_priority_tasks t
      where t.project_id = old.id and t.is_active = true
    ) then
      raise exception 'Projekti ka intervenime të hapura. Përfundo ose anulo intervenimet para mbylljes.';
    end if;

    if exists (
      select 1
      from public.evo_installation_batches b
      join public.evo_installations i on i.batch_id = b.id
      where b.project_id = old.id
        and i.status in ('available','claimed','in_progress')
    ) then
      raise exception 'Projekti ka instalime të hapura. Përfundo ose liro porositë para mbylljes.';
    end if;

    if exists (
      select 1 from public.work_reports r
      where r.project_id = old.id and r.status = 'pending'
    ) then
      raise exception 'Projekti ka raporte pune në pritje të verifikimit.';
    end if;

    if exists (
      select 1 from public.evo_gpon_reports g
      where g.project_id = old.id and g.status = 'pending'
    ) then
      raise exception 'Projekti ka raporte GPON në pritje të verifikimit.';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.evo_project_closeout_guard() from public, anon, authenticated;
drop trigger if exists evo_project_closeout_guard on public.projects;
create trigger evo_project_closeout_guard
before update of status on public.projects
for each row execute function public.evo_project_closeout_guard();
commit;
