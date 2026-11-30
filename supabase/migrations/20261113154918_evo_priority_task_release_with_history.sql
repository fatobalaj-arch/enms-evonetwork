create table if not exists public.evo_priority_task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.evo_priority_tasks(id) on delete restrict,
  actor_id uuid not null references public.profiles(id),
  worker_id uuid references public.profiles(id),
  event_type text not null check (char_length(event_type) between 2 and 60),
  previous_status text,
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists evo_priority_task_events_task_idx
  on public.evo_priority_task_events(task_id, created_at desc);
alter table public.evo_priority_task_events enable row level security;

create or replace function public.release_evo_priority_task(p_task_id uuid, p_admin_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_task public.evo_priority_tasks%rowtype;
  v_update public.evo_priority_task_updates%rowtype;
begin
  select role into v_role
  from public.profiles
  where id = p_admin_id and is_active = true;
  if v_role is distinct from 'admin' then
    raise exception 'Vetëm drejtori mund ta lirojë detyrën.';
  end if;

  select * into v_task
  from public.evo_priority_tasks
  where id = p_task_id
  for update;
  if not found then raise exception 'Detyra nuk u gjet.'; end if;
  if v_task.is_active is not true then raise exception 'Detyra është përfunduar ose çaktivizuar.'; end if;
  if v_task.claimed_by is null then raise exception 'Detyra është tashmë e lirë.'; end if;

  select * into v_update
  from public.evo_priority_task_updates
  where task_id = p_task_id and worker_id = v_task.claimed_by
  limit 1;

  insert into public.evo_priority_task_events
    (task_id, actor_id, worker_id, event_type, previous_status, note)
  values
    (p_task_id, p_admin_id, v_task.claimed_by, 'released', v_update.status,
     'Drejtori e liroi detyrën dhe e ktheu në dispozicion të punëtorëve.');

  update public.evo_priority_task_updates
  set status = 'new',
      accepted_at = null,
      started_at = null,
      completed_at = null,
      completion_comment = '',
      updated_at = now()
  where task_id = p_task_id and worker_id = v_task.claimed_by;

  update public.evo_priority_tasks
  set claimed_by = null, claimed_at = null
  where id = p_task_id;

  return jsonb_build_object(
    'ok', true,
    'task_id', p_task_id,
    'released_worker_id', v_task.claimed_by,
    'previous_status', v_update.status,
    'status', 'available'
  );
end;
$$;

revoke all on function public.release_evo_priority_task(uuid, uuid) from public, anon, authenticated;
grant execute on function public.release_evo_priority_task(uuid, uuid) to service_role;