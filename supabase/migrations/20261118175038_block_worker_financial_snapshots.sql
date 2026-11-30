create or replace function public.evo_guard_project_work_entry_financials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text;
begin
  if auth.uid() is null then
    return new;
  end if;
  select p.role into actor_role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true;

  if actor_role is distinct from 'admin' then
    if new.approved_unit_price_snapshot is not null
       or new.approved_total_snapshot is not null then
      raise exception 'Punëtori nuk mund të caktojë çmime ose vlera financiare.'
        using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (
      new.approved_unit_price_snapshot is distinct from old.approved_unit_price_snapshot
      or new.approved_total_snapshot is distinct from old.approved_total_snapshot
    ) then
      raise exception 'Vetëm administratori mund të ndryshojë vlerat financiare.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists evo_guard_project_work_entry_financials on public.project_work_entries;
create trigger evo_guard_project_work_entry_financials
before insert or update on public.project_work_entries
for each row execute function public.evo_guard_project_work_entry_financials();

revoke all on function public.evo_guard_project_work_entry_financials() from public, anon, authenticated;
