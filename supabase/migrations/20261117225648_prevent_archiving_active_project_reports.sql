create or replace function public.evo_block_archive_for_active_projects()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_project_id uuid;
  v_project_name text;
begin
  if jsonb_typeof(new.archive_data) = 'array' then
    for v_project_id in
      select distinct (entry->'report'->>'project_id')::uuid
      from jsonb_array_elements(new.archive_data) as entry
      where coalesce(entry->'report'->>'project_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    loop
      select p.name into v_project_name
      from public.projects p
      where p.id = v_project_id and lower(trim(p.status)) = 'active'
      limit 1;
      if v_project_name is not null then
        raise exception 'Arkivimi u ndalua: projekti "%" është ende aktiv. Mbylle projektin para arkivimit.', v_project_name;
      end if;
      v_project_name := null;
    end loop;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_block_archive_for_active_projects on public.work_reports_archive;
create trigger trg_block_archive_for_active_projects
before insert or update of archive_data on public.work_reports_archive
for each row execute function public.evo_block_archive_for_active_projects();
