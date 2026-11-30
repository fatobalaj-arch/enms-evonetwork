
alter table public.evo_priority_tasks
  add column if not exists project_id uuid references public.projects(id) on delete set null;

create index if not exists evo_priority_tasks_project_id_idx
  on public.evo_priority_tasks(project_id);

comment on column public.evo_priority_tasks.project_id is
  'Project assigned by the director; used to include completed intervention reports in project closeout.';

