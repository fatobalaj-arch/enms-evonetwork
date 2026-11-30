create or replace function public.claim_evo_priority_task(p_task_id uuid,p_worker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_task public.evo_priority_tasks%rowtype;
 v_update public.evo_priority_task_updates%rowtype;
begin
 if p_task_id is null or p_worker_id is null then
  raise exception 'Intervenimi ose punëtori nuk është i vlefshëm.';
 end if;

 if not exists(
  select 1 from public.profiles
  where id=p_worker_id and role='worker' and is_active is distinct from false
 ) then
  raise exception 'Llogaria e punëtorit nuk është aktive.';
 end if;

 update public.evo_priority_tasks
 set claimed_by=p_worker_id,claimed_at=now(),updated_at=now()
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

 insert into public.evo_priority_task_updates(task_id,worker_id,status,accepted_at,updated_at)
 values(p_task_id,p_worker_id,'accepted',now(),now())
 on conflict(task_id,worker_id) do update
 set status=case when public.evo_priority_task_updates.status='new'
                 then 'accepted' else public.evo_priority_task_updates.status end,
     accepted_at=coalesce(public.evo_priority_task_updates.accepted_at,now()),
     updated_at=now()
 where public.evo_priority_task_updates.status in ('new','accepted','in_progress')
 returning * into v_update;

 if not found then
  raise exception 'Caktimi i mëparshëm i punëtorit nuk lejon marrjen e kësaj detyre.';
 end if;

 return jsonb_build_object('ok',true,'task_id',p_task_id,'claimed_by',p_worker_id,
  'claimed_at',v_task.claimed_at,'status',v_update.status);
end;
$function$;
