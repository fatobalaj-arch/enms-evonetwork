
create or replace function public.block_gpon_expansion_from_regular_work()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.projects p
    where p.id = new.project_id
      and lower(p.name) = lower('Rahovica – Zgjerimi GPON')
  ) then
    raise exception 'Ky projekt është evidencë e zgjerimit GPON; raportet e zakonshme të punës nuk lejohen.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists block_gpon_project_work_reports on public.work_reports;
create trigger block_gpon_project_work_reports
before insert or update of project_id on public.work_reports
for each row execute function public.block_gpon_expansion_from_regular_work();

drop trigger if exists block_gpon_project_work_entries on public.project_work_entries;
create trigger block_gpon_project_work_entries
before insert or update of project_id on public.project_work_entries
for each row execute function public.block_gpon_expansion_from_regular_work();
