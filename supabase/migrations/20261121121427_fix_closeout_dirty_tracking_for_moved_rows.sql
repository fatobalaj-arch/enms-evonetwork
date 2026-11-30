create or replace function public.evo_closeout_mark_contract_change()
returns trigger language plpgsql security definer set search_path='public'
as $$
declare r record; v_old uuid; v_new uuid;
begin
 if tg_op <> 'INSERT' then v_old:=old.contract_id; end if;
 if tg_op <> 'DELETE' then v_new:=new.contract_id; end if;
 for r in
   select id from public.projects
   where contract_id in (v_old,v_new)
     and closed_at is null and coalesce(status,'active')='active'
 loop
   perform public.evo_mark_project_closeout_dirty(r.id);
 end loop;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_gpon_item()
returns trigger language plpgsql security definer set search_path='public','pg_temp'
as $$
declare v_old_report uuid; v_new_report uuid; v_project uuid;
begin
 if tg_op <> 'INSERT' then
   v_old_report:=old.report_id;
   select project_id into v_project from public.evo_gpon_reports where id=v_old_report;
   perform public.evo_mark_project_closeout_dirty(v_project);
 end if;
 if tg_op <> 'DELETE' then
   v_new_report:=new.report_id;
   select project_id into v_project from public.evo_gpon_reports where id=v_new_report;
   if v_new_report is distinct from v_old_report then perform public.evo_mark_project_closeout_dirty(v_project);
   elsif tg_op='INSERT' then perform public.evo_mark_project_closeout_dirty(v_project);
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_installation()
returns trigger language plpgsql security definer set search_path='public'
as $$
declare v_old_batch uuid; v_new_batch uuid; v_project uuid;
begin
 if tg_op <> 'INSERT' then
   v_old_batch:=old.batch_id;
   select project_id into v_project from public.evo_installation_batches where id=v_old_batch;
   perform public.evo_mark_project_closeout_dirty(v_project);
 end if;
 if tg_op <> 'DELETE' then
   v_new_batch:=new.batch_id;
   select project_id into v_project from public.evo_installation_batches where id=v_new_batch;
   if v_new_batch is distinct from v_old_batch or tg_op='INSERT' then perform public.evo_mark_project_closeout_dirty(v_project); end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_project_id_row()
returns trigger language plpgsql security definer set search_path='public'
as $$
begin
 if tg_op <> 'INSERT' then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
 if tg_op <> 'DELETE' and (tg_op='INSERT' or new.project_id is distinct from old.project_id) then perform public.evo_mark_project_closeout_dirty(new.project_id); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_work_report()
returns trigger language plpgsql security definer set search_path='public','pg_temp'
as $$
declare v_old_project uuid; v_new_project uuid; v_old_report uuid; v_new_report uuid;
begin
 if tg_table_name='work_reports' then
   if tg_op <> 'INSERT' then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
   if tg_op <> 'DELETE' and (tg_op='INSERT' or new.project_id is distinct from old.project_id) then perform public.evo_mark_project_closeout_dirty(new.project_id); end if;
 else
   if tg_op <> 'INSERT' then
     v_old_report:=old.report_id;
     select project_id into v_old_project from public.work_reports where id=v_old_report;
     perform public.evo_mark_project_closeout_dirty(v_old_project);
   end if;
   if tg_op <> 'DELETE' then
     v_new_report:=new.report_id;
     select project_id into v_new_project from public.work_reports where id=v_new_report;
     if v_new_report is distinct from v_old_report or tg_op='INSERT' then perform public.evo_mark_project_closeout_dirty(v_new_project); end if;
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_intervention()
returns trigger language plpgsql security definer set search_path='public'
as $$
declare v_old_project uuid; v_new_project uuid;
begin
 if tg_table_name='evo_intervention_finance' then
   if tg_op <> 'INSERT' then select project_id into v_old_project from public.evo_priority_tasks where id=old.priority_task_id; end if;
   if tg_op <> 'DELETE' then select project_id into v_new_project from public.evo_priority_tasks where id=new.priority_task_id; end if;
 elsif tg_table_name='evo_intervention_finance_items' then
   if tg_op <> 'INSERT' then select t.project_id into v_old_project from public.evo_intervention_finance f join public.evo_priority_tasks t on t.id=f.priority_task_id where f.id=old.intervention_finance_id; end if;
   if tg_op <> 'DELETE' then select t.project_id into v_new_project from public.evo_intervention_finance f join public.evo_priority_tasks t on t.id=f.priority_task_id where f.id=new.intervention_finance_id; end if;
 elsif tg_table_name='evo_intervention_expense_reports' then
   if tg_op <> 'INSERT' then select project_id into v_old_project from public.evo_priority_tasks where id=old.priority_task_id; end if;
   if tg_op <> 'DELETE' then select project_id into v_new_project from public.evo_priority_tasks where id=new.priority_task_id; end if;
 elsif tg_table_name='evo_intervention_expense_report_items' then
   if tg_op <> 'INSERT' then select t.project_id into v_old_project from public.evo_intervention_expense_reports r join public.evo_priority_tasks t on t.id=r.priority_task_id where r.id=old.report_id; end if;
   if tg_op <> 'DELETE' then select t.project_id into v_new_project from public.evo_intervention_expense_reports r join public.evo_priority_tasks t on t.id=r.priority_task_id where r.id=new.report_id; end if;
 end if;
 if v_old_project is not null then perform public.evo_mark_project_closeout_dirty(v_old_project); end if;
 if v_new_project is not null and v_new_project is distinct from v_old_project then perform public.evo_mark_project_closeout_dirty(v_new_project); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

revoke all on function public.evo_closeout_mark_contract_change() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_gpon_item() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_installation() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_project_id_row() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_work_report() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_intervention() from public,anon,authenticated;

