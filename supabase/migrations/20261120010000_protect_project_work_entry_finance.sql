-- Keep approved project-work prices private to administrators.
-- Workers read their own entries only through the existing price-free view.
drop policy if exists project_work_entries_read on public.project_work_entries;
create policy project_work_entries_read
  on public.project_work_entries
  for select
  to authenticated
  using ((select private.is_admin()));

create or replace function public.evo_protect_project_work_entry_finance()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not coalesce((select private.is_admin()), false) then
    new.approved_unit_price_snapshot := null;
    new.approved_total_snapshot := null;
  end if;
  return new;
end
$function$;

drop trigger if exists evo_protect_project_work_entry_finance on public.project_work_entries;
create trigger evo_protect_project_work_entry_finance
before insert or update on public.project_work_entries
for each row
execute function public.evo_protect_project_work_entry_finance();

revoke all on function public.evo_protect_project_work_entry_finance() from public, anon, authenticated;

-- The worker view intentionally excludes all financial snapshot columns.
revoke all on public.evo_worker_project_work_entries from anon;
grant select on public.evo_worker_project_work_entries to authenticated;
