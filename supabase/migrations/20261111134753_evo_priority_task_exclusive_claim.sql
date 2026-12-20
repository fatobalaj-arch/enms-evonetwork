begin;
alter table public.evo_priority_tasks
 add column if not exists claimed_by uuid references public.profiles(id),
 add column if not exists claimed_at timestamptz;
create index if not exists evo_priority_tasks_claimed_by_idx
 on public.evo_priority_tasks(claimed_by) where claimed_by is not null;

create or replace function public.claim_evo_priority_task(p_task_id uuid,p_worker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
 v_task public.evo_priority_tasks%rowtype;
 v_update public.evo_priority_task_updates%rowtype;
begin
 update public.evo_priority_tasks
 set claimed_by=p_worker_id,claimed_at=now()
 where id=p_task_id and is_active=true and claimed_by is null
 returning * into v_task;

 if not found then
  select * into v_task from public.evo_priority_tasks where id=p_task_id;
  if not found or v_task.is_active=false then
   return jsonb_build_object('ok',false,'reason','not_available');
  end if;
  if v_task.claimed_by=p_worker_id then
   select * into v_update from public.evo_priority_task_updates
    where task_id=p_task_id and worker_id=p_worker_id;
   return jsonb_build_object('ok',true,'already_claimed',true,'task_id',p_task_id,'status',coalesce(v_update.status,'accepted'));
  end if;
  return jsonb_build_object('ok',false,'reason','already_claimed','claimed_by',v_task.claimed_by);
 end if;

 update public.evo_priority_task_updates
 set status='accepted',accepted_at=now(),updated_at=now()
 where task_id=p_task_id and worker_id=p_worker_id and status='new'
 returning * into v_update;

 if not found then
  raise exception 'Worker assignment row missing for priority task %',p_task_id;
 end if;

 return jsonb_build_object('ok',true,'task_id',p_task_id,'claimed_by',p_worker_id,'claimed_at',v_task.claimed_at,'status',v_update.status);
end;
$$;

revoke all on function public.claim_evo_priority_task(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_evo_priority_task(uuid,uuid) to service_role;
commit;