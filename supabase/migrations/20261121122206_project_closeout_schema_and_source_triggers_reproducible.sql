-- Reproducible project-closeout schema and source invalidation triggers.
create table if not exists public.evo_project_closeout_state (
  project_id uuid primary key references public.projects(id) on delete cascade,
  contract_id uuid,
  status text not null default 'pending'
    check (status in ('pending','ready','review_needed','error')),
  snapshot jsonb not null default '{}'::jsonb,
  source_revision bigint not null default 1,
  refreshed_revision bigint not null default 0,
  last_source_change_at timestamptz,
  refreshed_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);
create index if not exists evo_project_closeout_state_status_idx
  on public.evo_project_closeout_state(status,last_source_change_at);
alter table public.evo_project_closeout_state enable row level security;
drop policy if exists evo_project_closeout_state_admin_all on public.evo_project_closeout_state;
create policy evo_project_closeout_state_admin_all on public.evo_project_closeout_state
  for all using (private.is_admin()) with check (private.is_admin());
grant select on public.evo_project_closeout_state to authenticated,service_role;
grant all on public.evo_project_closeout_state to service_role;

create or replace function public.evo_mark_project_closeout_dirty(p_project_id uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if p_project_id is null then return; end if;
 insert into public.evo_project_closeout_state(project_id,status,source_revision,last_source_change_at,updated_at)
 values(p_project_id,'pending',1,now(),now())
 on conflict(project_id) do update set status='pending',
 source_revision=public.evo_project_closeout_state.source_revision+1,
 last_source_change_at=now(),last_error=null,updated_at=now();
end $$;

create or replace function public.evo_closeout_mark_project_row()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_old uuid; v_new uuid;
begin
 if tg_table_name='projects' then
   if tg_op <> 'INSERT' then v_old:=old.id; end if;
   if tg_op <> 'DELETE' then v_new:=new.id; end if;
 else
   if tg_op <> 'INSERT' then v_old:=old.project_id; end if;
   if tg_op <> 'DELETE' then v_new:=new.project_id; end if;
 end if;
 if v_old is not null then perform public.evo_mark_project_closeout_dirty(v_old); end if;
 if v_new is not null and v_new is distinct from v_old then perform public.evo_mark_project_closeout_dirty(v_new); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_project_entry()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if tg_op <> 'INSERT' then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
 if tg_op <> 'DELETE' and (tg_op='INSERT' or new.project_id is distinct from old.project_id) then
   perform public.evo_mark_project_closeout_dirty(new.project_id);
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_project_id_row()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if tg_op <> 'INSERT' then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
 if tg_op <> 'DELETE' and (tg_op='INSERT' or new.project_id is distinct from old.project_id) then
   perform public.evo_mark_project_closeout_dirty(new.project_id);
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_work_report()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_old_project uuid; v_new_project uuid; v_old_report uuid; v_new_report uuid;
begin
 if tg_table_name='work_reports' then
   if tg_op <> 'INSERT' then perform public.evo_mark_project_closeout_dirty(old.project_id); end if;
   if tg_op <> 'DELETE' and (tg_op='INSERT' or new.project_id is distinct from old.project_id) then
     perform public.evo_mark_project_closeout_dirty(new.project_id);
   end if;
 else
   if tg_op <> 'INSERT' then
     v_old_report:=old.report_id;
     select project_id into v_old_project from public.work_reports where id=v_old_report;
     perform public.evo_mark_project_closeout_dirty(v_old_project);
   end if;
   if tg_op <> 'DELETE' then
     v_new_report:=new.report_id;
     select project_id into v_new_project from public.work_reports where id=v_new_report;
     if v_new_report is distinct from v_old_report or tg_op='INSERT' then
       perform public.evo_mark_project_closeout_dirty(v_new_project);
     end if;
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_gpon_item()
returns trigger language plpgsql security definer set search_path=''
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
   if v_new_report is distinct from v_old_report or tg_op='INSERT' then
     perform public.evo_mark_project_closeout_dirty(v_project);
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_installation()
returns trigger language plpgsql security definer set search_path=''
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
   if v_new_batch is distinct from v_old_batch or tg_op='INSERT' then
     perform public.evo_mark_project_closeout_dirty(v_project);
   end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_closeout_mark_intervention()
returns trigger language plpgsql security definer set search_path=''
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

create or replace function public.evo_closeout_mark_contract_change()
returns trigger language plpgsql security definer set search_path=''
as $$
declare r record; v_old uuid; v_new uuid;
begin
 if tg_op <> 'INSERT' then v_old:=old.contract_id; end if;
 if tg_op <> 'DELETE' then v_new:=new.contract_id; end if;
 for r in select id from public.projects
   where contract_id in (v_old,v_new) and closed_at is null and coalesce(status,'active')='active'
 loop perform public.evo_mark_project_closeout_dirty(r.id); end loop;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.evo_project_closeout_guard()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.status in ('completed','archived') and old.status not in ('completed','archived') then
   if exists(select 1 from public.evo_priority_tasks t where t.project_id=old.id and t.is_active=true) then
     raise exception 'Projekti ka intervenime të hapura. Përfundo ose anulo intervenimet para mbylljes.';
   end if;
   if exists(select 1 from public.evo_installation_batches b join public.evo_installations i on i.batch_id=b.id
     where b.project_id=old.id and i.status in ('available','claimed','in_progress')) then
     raise exception 'Projekti ka instalime të hapura. Përfundo ose liro porositë para mbylljes.';
   end if;
   if exists(select 1 from public.work_reports r where r.project_id=old.id and r.status='pending') then
     raise exception 'Projekti ka raporte pune në pritje të verifikimit.';
   end if;
   if exists(select 1 from public.evo_gpon_reports g where g.project_id=old.id and g.status='pending') then
     raise exception 'Projekti ka raporte GPON në pritje të verifikimit.';
   end if;
 end if;
 return new;
end $$;

drop trigger if exists evo_project_closeout_guard on public.projects;
create trigger evo_project_closeout_guard before update of status on public.projects
for each row execute function public.evo_project_closeout_guard();
drop trigger if exists evo_projects_closeout_dirty on public.projects;
create trigger evo_projects_closeout_dirty after insert or update of status,contract_id,closed_at on public.projects
for each row execute function public.evo_closeout_mark_project_row();

drop trigger if exists evo_gpon_reports_closeout_dirty on public.evo_gpon_reports;
create trigger evo_gpon_reports_closeout_dirty after insert or update or delete on public.evo_gpon_reports
for each row execute function public.evo_closeout_mark_project_row();
drop trigger if exists evo_installation_batches_closeout_dirty on public.evo_installation_batches;
create trigger evo_installation_batches_closeout_dirty after insert or update or delete on public.evo_installation_batches
for each row execute function public.evo_closeout_mark_project_row();
drop trigger if exists evo_priority_tasks_closeout_dirty on public.evo_priority_tasks;
create trigger evo_priority_tasks_closeout_dirty after insert or update or delete on public.evo_priority_tasks
for each row execute function public.evo_closeout_mark_project_row();

drop trigger if exists evo_work_reports_closeout_dirty on public.work_reports;
create trigger evo_work_reports_closeout_dirty after insert or update or delete on public.work_reports
for each row execute function public.evo_closeout_mark_work_report();
drop trigger if exists evo_work_report_items_closeout_dirty on public.work_report_items;
create trigger evo_work_report_items_closeout_dirty after insert or update or delete on public.work_report_items
for each row execute function public.evo_closeout_mark_work_report();
drop trigger if exists evo_project_work_entries_closeout_dirty on public.project_work_entries;
create trigger evo_project_work_entries_closeout_dirty after insert or update or delete on public.project_work_entries
for each row execute function public.evo_closeout_mark_project_entry();
drop trigger if exists evo_gpon_report_items_closeout_dirty on public.evo_gpon_report_items;
create trigger evo_gpon_report_items_closeout_dirty after insert or update or delete on public.evo_gpon_report_items
for each row execute function public.evo_closeout_mark_gpon_item();

drop trigger if exists evo_closeout_installations_dirty on public.evo_installations;
create trigger evo_closeout_installations_dirty after insert or update or delete on public.evo_installations
for each row execute function public.evo_closeout_mark_installation();
drop trigger if exists evo_closeout_intervention_finance_dirty on public.evo_intervention_finance;
create trigger evo_closeout_intervention_finance_dirty after insert or update or delete on public.evo_intervention_finance
for each row execute function public.evo_closeout_mark_intervention();
drop trigger if exists evo_closeout_intervention_items_dirty on public.evo_intervention_finance_items;
create trigger evo_closeout_intervention_items_dirty after insert or update or delete on public.evo_intervention_finance_items
for each row execute function public.evo_closeout_mark_intervention();
drop trigger if exists evo_closeout_expense_reports_dirty on public.evo_intervention_expense_reports;
create trigger evo_closeout_expense_reports_dirty after insert or update or delete on public.evo_intervention_expense_reports
for each row execute function public.evo_closeout_mark_intervention();
drop trigger if exists evo_closeout_expense_items_dirty on public.evo_intervention_expense_report_items;
create trigger evo_closeout_expense_items_dirty after insert or update or delete on public.evo_intervention_expense_report_items
for each row execute function public.evo_closeout_mark_intervention();

drop trigger if exists evo_closeout_project_positions_dirty on public.project_positions;
create trigger evo_closeout_project_positions_dirty after insert or update or delete on public.project_positions
for each row execute function public.evo_closeout_mark_project_id_row();
drop trigger if exists evo_closeout_mappings_dirty on public.evo_project_closeout_mappings;
create trigger evo_closeout_mappings_dirty after insert or update or delete on public.evo_project_closeout_mappings
for each row execute function public.evo_closeout_mark_project_id_row();
drop trigger if exists evo_closeout_contract_items_dirty on public.evo_contract_items;
create trigger evo_closeout_contract_items_dirty after insert or update or delete on public.evo_contract_items
for each row execute function public.evo_closeout_mark_contract_change();
drop trigger if exists evo_closeout_catalog_mappings_dirty on public.evo_catalog_contract_mappings;
create trigger evo_closeout_catalog_mappings_dirty after insert or update or delete on public.evo_catalog_contract_mappings
for each row execute function public.evo_closeout_mark_contract_change();

insert into public.evo_project_closeout_state(project_id,status,source_revision,last_source_change_at,updated_at)
select id,'pending',1,now(),now() from public.projects
where closed_at is null and coalesce(status,'active')='active'
on conflict(project_id) do nothing;

revoke all on function public.evo_mark_project_closeout_dirty(uuid) from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_project_row() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_project_entry() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_project_id_row() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_work_report() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_gpon_item() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_installation() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_intervention() from public,anon,authenticated;
revoke all on function public.evo_closeout_mark_contract_change() from public,anon,authenticated;
revoke all on function public.evo_project_closeout_guard() from public,anon,authenticated;

