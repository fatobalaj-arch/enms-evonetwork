
create or replace function public.evo_closeout_mark_installation()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_batch uuid; v_project uuid;
begin
 v_batch := coalesce(new.batch_id, old.batch_id);
 select project_id into v_project from public.evo_installation_batches where id=v_batch;
 if v_project is not null then perform public.evo_mark_project_closeout_dirty(v_project); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists evo_closeout_installations_dirty on public.evo_installations;
create trigger evo_closeout_installations_dirty after insert or update or delete on public.evo_installations
for each row execute function public.evo_closeout_mark_installation();

create or replace function public.evo_closeout_mark_intervention()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_task uuid; v_project uuid; v_finance uuid; v_report uuid;
begin
 if tg_table_name='evo_intervention_finance' then
   v_task:=coalesce(new.priority_task_id,old.priority_task_id);
 elsif tg_table_name='evo_intervention_finance_items' then
   v_finance:=coalesce(new.intervention_finance_id,old.intervention_finance_id);
   select priority_task_id into v_task from public.evo_intervention_finance where id=v_finance;
 elsif tg_table_name='evo_intervention_expense_reports' then
   v_task:=coalesce(new.priority_task_id,old.priority_task_id);
 elsif tg_table_name='evo_intervention_expense_report_items' then
   v_report:=coalesce(new.report_id,old.report_id);
   select priority_task_id into v_task from public.evo_intervention_expense_reports where id=v_report;
 end if;
 select project_id into v_project from public.evo_priority_tasks where id=v_task;
 if v_project is not null then perform public.evo_mark_project_closeout_dirty(v_project); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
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

create or replace function public.evo_closeout_mark_contract_change()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_contract uuid; r record;
begin
 v_contract:=coalesce(new.contract_id,old.contract_id);
 if v_contract is not null then
  for r in select id from public.projects where contract_id=v_contract and closed_at is null and coalesce(status,'active')='active'
  loop perform public.evo_mark_project_closeout_dirty(r.id); end loop;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists evo_closeout_contract_items_dirty on public.evo_contract_items;
create trigger evo_closeout_contract_items_dirty after insert or update or delete on public.evo_contract_items
for each row execute function public.evo_closeout_mark_contract_change();
drop trigger if exists evo_closeout_catalog_mappings_dirty on public.evo_catalog_contract_mappings;
create trigger evo_closeout_catalog_mappings_dirty after insert or update or delete on public.evo_catalog_contract_mappings
for each row execute function public.evo_closeout_mark_contract_change();

create or replace function public.evo_closeout_mark_project_id_row()
returns trigger language plpgsql security definer set search_path=public
as $$
declare v_project uuid;
begin
 v_project:=coalesce(new.project_id,old.project_id);
 if v_project is not null then perform public.evo_mark_project_closeout_dirty(v_project); end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
drop trigger if exists evo_closeout_project_positions_dirty on public.project_positions;
create trigger evo_closeout_project_positions_dirty after insert or update or delete on public.project_positions
for each row execute function public.evo_closeout_mark_project_id_row();
drop trigger if exists evo_closeout_mappings_dirty on public.evo_project_closeout_mappings;
create trigger evo_closeout_mappings_dirty after insert or update or delete on public.evo_project_closeout_mappings
for each row execute function public.evo_closeout_mark_project_id_row();

revoke all on function public.evo_closeout_mark_installation() from public, anon, authenticated;
revoke all on function public.evo_closeout_mark_intervention() from public, anon, authenticated;
revoke all on function public.evo_closeout_mark_contract_change() from public, anon, authenticated;
revoke all on function public.evo_closeout_mark_project_id_row() from public, anon, authenticated;

