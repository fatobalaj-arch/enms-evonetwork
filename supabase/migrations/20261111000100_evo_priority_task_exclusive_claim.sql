begin;
-- Replay-safe bootstrap: the applied base migration is recorded with a late reconciled version.
-- Create the base priority-task tables before this claim migration so a chronological replay works.
-- All CREATE/INDEX/RLS/grant statements below are idempotent and preserve existing rows.
create table if not exists public.evo_priority_tasks (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(btrim(title)) between 2 and 160),
 description text not null default '' check (char_length(description) <= 4000),
 location text not null default '' check (char_length(location) <= 300),
 due_date date not null default (timezone('Europe/Belgrade', now())::date),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 is_active boolean not null default true
);
create table if not exists public.evo_priority_task_updates (
 id uuid primary key default gen_random_uuid(),
 task_id uuid not null references public.evo_priority_tasks(id) on delete cascade,
 worker_id uuid not null references public.profiles(id),
 status text not null default 'new' check (status in ('new','accepted','in_progress','completed')),
 accepted_at timestamptz,
 started_at timestamptz,
 completed_at timestamptz,
 updated_at timestamptz not null default now(),
 unique(task_id,worker_id)
);
create index if not exists evo_priority_tasks_active_due_idx on public.evo_priority_tasks(is_active,due_date desc,created_at desc);
create index if not exists evo_priority_task_updates_worker_idx on public.evo_priority_task_updates(worker_id,status,updated_at desc);
create index if not exists evo_priority_task_updates_task_idx on public.evo_priority_task_updates(task_id);
alter table public.evo_priority_tasks enable row level security;
alter table public.evo_priority_task_updates enable row level security;
revoke all privileges on table public.evo_priority_tasks from anon,authenticated;
revoke all privileges on table public.evo_priority_task_updates from anon,authenticated;
grant all privileges on table public.evo_priority_tasks to service_role;
grant all privileges on table public.evo_priority_task_updates to service_role;

-- Claim RPC, explicitly hardened here because the live hardening migration is already recorded.
alter table public.evo_priority_tasks
 add column if not exists claimed_by uuid references public.profiles(id),
 add column if not exists claimed_at timestamptz;
create index if not exists evo_priority_tasks_claimed_by_idx
 on public.evo_priority_tasks(claimed_by) where claimed_by is not null;
create or replace function public.claim_evo_priority_task(p_task_id uuid,p_worker_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $
declare v_task public.evo_priority_tasks%rowtype; v_update public.evo_priority_task_updates%rowtype;
begin
 update public.evo_priority_tasks set claimed_by=p_worker_id,claimed_at=now()
 where id=p_task_id and is_active=true and claimed_by is null returning * into v_task;
 if not found then
  select * into v_task from public.evo_priority_tasks where id=p_task_id;
  if not found or v_task.is_active=false then return jsonb_build_object('ok',false,'reason','not_available'); end if;
  if v_task.claimed_by=p_worker_id then
   select * into v_update from public.evo_priority_task_updates where task_id=p_task_id and worker_id=p_worker_id;
   return jsonb_build_object('ok',true,'already_claimed',true,'task_id',p_task_id,'status',coalesce(v_update.status,'accepted'));
  end if;
  return jsonb_build_object('ok',false,'reason','already_claimed','claimed_by',v_task.claimed_by);
 end if;
 update public.evo_priority_task_updates set status='accepted',accepted_at=now(),updated_at=now()
 where task_id=p_task_id and worker_id=p_worker_id and status='new' returning * into v_update;
 if not found then raise exception 'Worker assignment row missing for priority task %',p_task_id; end if;
 return jsonb_build_object('ok',true,'task_id',p_task_id,'claimed_by',p_worker_id,'claimed_at',v_task.claimed_at,'status',v_update.status);
end; $$;
revoke all on function public.claim_evo_priority_task(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_evo_priority_task(uuid,uuid) to service_role;
commit;
