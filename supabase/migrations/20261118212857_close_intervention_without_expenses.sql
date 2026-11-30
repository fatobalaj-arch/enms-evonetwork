begin;

create or replace function public.evo_close_priority_intervention_without_expenses(
  p_task_id uuid,
  p_worker_id uuid,
  p_comment text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_now timestamptz := now();
begin
  if p_task_id is null or p_worker_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000 then
    raise exception 'Shkruaj komentin e punës (3 deri në 3000 karaktere).';
  end if;
  if not exists (
    select 1 from public.profiles
    where id=p_worker_id and role='worker' and is_active is distinct from false
  ) then raise exception 'Llogaria e punëtorit nuk është aktive.'; end if;

  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Vetëm punëtori përgjegjës mund ta mbyllë intervenimin.';
  end if;
  if not v_task.is_active then
    return jsonb_build_object('ok',true,'closed',true,'already_closed',true,
      'task_title',v_task.title,'location',v_task.location);
  end if;

  update public.evo_priority_tasks
  set is_active=false,closed_at=coalesce(closed_at,v_now),
      closed_by=coalesce(closed_by,p_worker_id),
      resolution_note=left(trim(p_comment),3000),updated_at=v_now
  where id=p_task_id and is_active=true;

  insert into public.evo_priority_task_updates
    (task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values (p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict (task_id,worker_id) do update
    set status='completed',completion_comment=excluded.completion_comment,
        completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
        updated_at=excluded.updated_at;

  return jsonb_build_object('ok',true,'closed',true,'expense_report_created',false,
    'task_title',v_task.title,'location',v_task.location);
end;
$$;

revoke all on function public.evo_close_priority_intervention_without_expenses(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.evo_close_priority_intervention_without_expenses(uuid,uuid,text) to service_role;

commit;

