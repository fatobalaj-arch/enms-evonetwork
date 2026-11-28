begin;
alter table public.evo_priority_tasks
  add column if not exists client_name text;
alter table public.evo_priority_tasks
  add constraint evo_priority_tasks_client_name_length
  check (client_name is null or char_length(client_name) <= 200);

create or replace function public.evo_submit_priority_intervention_expense_report(
  p_task_id uuid, p_worker_id uuid, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
 v_task public.evo_priority_tasks%rowtype;
 v_project public.projects%rowtype;
 v_report_id uuid;
 v_total numeric(14,2);
 v_count integer;
 v_unmapped integer;
begin
 if p_task_id is null or p_worker_id is null or jsonb_typeof(p_items)<>'array'
   or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>100 then
  raise exception 'Raporti duhet të ketë 1 deri në 100 pozicione.';
 end if;
 if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
  raise exception 'Llogaria e punëtorit nuk është aktive.';
 end if;
 select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
 if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
 if v_task.claimed_by is distinct from p_worker_id then raise exception 'Vetëm punëtori përgjegjës mund të raportojë punën.'; end if;
 if not v_task.is_active then raise exception 'Intervenimi është mbyllur; raporti nuk mund të ndryshohet.'; end if;
 select * into v_project from public.projects where id=v_task.project_id;
 if exists(select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
   where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
   or nullif(trim(coalesce(x.unit,'')),'') is null or length(x.unit)>40 or length(coalesce(x.description,''))>1000) then
  raise exception 'Pozicionet, sasitë ose njësitë nuk janë të vlefshme.';
 end if;
 select count(*) into v_count from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
 if v_count<>jsonb_array_length(p_items) then raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.'; end if;
 if exists(select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  left join public.work_positions wp on wp.id=x.position_id and wp.is_active is distinct from false
  where wp.id is null) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;
 select id into v_report_id from public.evo_intervention_expense_reports where priority_task_id=p_task_id;
 if v_report_id is not null then return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',true); end if;

 select count(*) into v_unmapped
 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
 join public.work_positions wp on wp.id=x.position_id
 left join lateral (
  select count(*) as matches from public.evo_contract_items ci
  where ci.contract_id=v_project.contract_id
   and lower(trim(ci.description))=lower(trim(wp.name))
   and lower(trim(ci.unit))=lower(trim(x.unit))
 ) m on true
 where coalesce(m.matches,0)<>1;

 select round(sum(x.quantity*ci.unit_price),2) into v_total
 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
 join public.work_positions wp on wp.id=x.position_id
 join public.evo_contract_items ci on ci.contract_id=v_project.contract_id
  and lower(trim(ci.description))=lower(trim(wp.name))
  and lower(trim(ci.unit))=lower(trim(x.unit));

 insert into public.evo_intervention_expense_reports(priority_task_id,worker_id,status,calculated_total,review_note)
 values(p_task_id,p_worker_id,case when v_unmapped>0 or v_project.contract_id is null then 'review_required' else 'pending' end,
  coalesce(v_total,0),case when v_unmapped>0 or v_project.contract_id is null then 'Pozicionet kërkojnë lidhje manuale me kontratën.' else null end)
 returning id into v_report_id;

 insert into public.evo_intervention_expense_report_items(report_id,position_id,quantity,unit,description,unit_price_snapshot)
 select v_report_id,x.position_id,x.quantity,trim(x.unit),left(coalesce(x.description,''),1000),
  coalesce((select ci.unit_price from public.evo_contract_items ci
   join public.work_positions wp on wp.id=x.position_id
   where ci.contract_id=v_project.contract_id
    and lower(trim(ci.description))=lower(trim(wp.name))
    and lower(trim(ci.unit))=lower(trim(x.unit)) limit 1),0)
 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);

 return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',false,'review_required',v_unmapped>0 or v_project.contract_id is null);
end; $$;
revoke all on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.evo_submit_priority_intervention_expense_report(uuid,uuid,jsonb) to service_role;
commit;
