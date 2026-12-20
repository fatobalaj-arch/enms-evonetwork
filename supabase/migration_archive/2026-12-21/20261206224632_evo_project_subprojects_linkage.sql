
create table if not exists public.evo_project_subprojects (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  name text not null check (length(trim(name)) between 2 and 160),
  normalized_name text not null,
  location_aliases text[] not null default '{}'::text[],
  description text,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evo_project_subprojects_project_name_unique unique(project_id, normalized_name),
  constraint evo_project_subprojects_id_project_unique unique(id, project_id)
);

create index if not exists evo_project_subprojects_active_idx
  on public.evo_project_subprojects(project_id, is_active, normalized_name);

alter table public.evo_project_subprojects enable row level security;
grant select, insert, update on public.evo_project_subprojects to authenticated;
grant all on public.evo_project_subprojects to service_role;

drop policy if exists evo_project_subprojects_read on public.evo_project_subprojects;
create policy evo_project_subprojects_read
  on public.evo_project_subprojects for select to authenticated
  using (is_active is true or (select private.is_admin()));

drop policy if exists evo_project_subprojects_admin_insert on public.evo_project_subprojects;
create policy evo_project_subprojects_admin_insert
  on public.evo_project_subprojects for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists evo_project_subprojects_admin_update on public.evo_project_subprojects;
create policy evo_project_subprojects_admin_update
  on public.evo_project_subprojects for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter table public.work_reports
  add column if not exists project_subproject_id uuid;

alter table public.evo_project_text_reports
  add column if not exists project_subproject_id uuid;

alter table public.evo_gpon_reports
  add column if not exists project_subproject_id uuid;

alter table public.evo_gpon_expansion_records
  add column if not exists project_subproject_id uuid;

alter table public.evo_priority_tasks
  add column if not exists target_project_id uuid,
  add column if not exists target_subproject_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='work_reports_subproject_project_fk') then
    alter table public.work_reports
      add constraint work_reports_subproject_project_fk
      foreign key (project_subproject_id, project_id)
      references public.evo_project_subprojects(id, project_id)
      on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='evo_project_text_reports_subproject_project_fk') then
    alter table public.evo_project_text_reports
      add constraint evo_project_text_reports_subproject_project_fk
      foreign key (project_subproject_id, project_id)
      references public.evo_project_subprojects(id, project_id)
      on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='evo_gpon_reports_subproject_project_fk') then
    alter table public.evo_gpon_reports
      add constraint evo_gpon_reports_subproject_project_fk
      foreign key (project_subproject_id, project_id)
      references public.evo_project_subprojects(id, project_id)
      on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='evo_gpon_expansion_records_subproject_project_fk') then
    alter table public.evo_gpon_expansion_records
      add constraint evo_gpon_expansion_records_subproject_project_fk
      foreign key (project_subproject_id, project_id)
      references public.evo_project_subprojects(id, project_id)
      on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname='evo_priority_tasks_target_subproject_project_fk') then
    alter table public.evo_priority_tasks
      add constraint evo_priority_tasks_target_subproject_project_fk
      foreign key (target_subproject_id, target_project_id)
      references public.evo_project_subprojects(id, project_id)
      on delete restrict;
  end if;
end $$;

create or replace function public.evo_attach_intervention_subproject_to_report()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_target_project_id uuid;
  v_target_subproject_id uuid;
begin
  if new.source_intervention_task_id is null then
    return new;
  end if;
  select t.target_project_id, t.target_subproject_id
    into v_target_project_id, v_target_subproject_id
  from public.evo_priority_tasks t
  where t.id = new.source_intervention_task_id;
  if v_target_subproject_id is not null then
    if v_target_project_id is distinct from new.project_id then
      raise exception 'Nënprojekti i intervenimit nuk përputhet me projektin e raportit.';
    end if;
    new.project_subproject_id := v_target_subproject_id;
  end if;
  return new;
end;
$$;

drop trigger if exists evo_attach_intervention_subproject_to_report on public.work_reports;
create trigger evo_attach_intervention_subproject_to_report
before insert or update of source_intervention_task_id, project_id
on public.work_reports
for each row execute function public.evo_attach_intervention_subproject_to_report();

insert into public.evo_project_subprojects(project_id, name, normalized_name, location_aliases, description)
select p.id, v.name, lower(regexp_replace(trim(v.name), '\s+', ' ', 'g')),
       v.aliases, 'Nënprojekt/lokacion i projektit Rahovica.'
from public.projects p
cross join (values
  ('Papazi', array['Papazi']::text[]),
  ('Talinovci', array['Talinovci','Talinoc']::text[]),
  ('Sazli', array['Sazli']::text[]),
  ('Papaz Softaj', array['Papaz Softaj','Softaj']::text[]),
  ('Rahovica', array['Rahovica','Rahovicë']::text[]),
  ('Mirosala', array['Mirosala']::text[])
) as v(name, aliases)
where lower(trim(p.name)) = 'rahovica'
on conflict (project_id, normalized_name) do update
set location_aliases = excluded.location_aliases,
    updated_at = now();

drop trigger if exists trg_evo_audit_change on public.evo_project_subprojects;
create trigger trg_evo_audit_change
after insert or update or delete on public.evo_project_subprojects
for each row execute function public.evo_capture_change_audit();
