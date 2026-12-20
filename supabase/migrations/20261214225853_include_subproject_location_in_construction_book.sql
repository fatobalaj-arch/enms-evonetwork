
create or replace function private.evo_sync_construction_book_entry(p_source_type text,p_report_id uuid,p_item_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_book_id uuid; v_entry_date date; v_location text; v_position_number text;
 v_position_description text; v_technical_specification text; v_unit text; v_qty numeric;
 v_note text; v_supervisor text; v_created_by uuid; v_contract_item_id uuid;
begin
 if p_source_type='work' then
  select b.id,r.report_date,sp.name,coalesce(wp.code,wp.name),
   coalesce(nullif(i.description,''),wp.name,'Pozicion pune'),
   coalesce(wp.description,r.description),i.unit,i.quantity,r.description,pr.full_name,r.worker_id,i.contract_item_id
  into v_book_id,v_entry_date,v_location,v_position_number,v_position_description,
   v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.work_report_items i join public.work_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  left join public.evo_project_subprojects sp on sp.id=r.project_subproject_id
  left join public.work_positions wp on wp.id=i.position_id left join public.profiles pr on pr.id=r.worker_id
  where i.id=p_item_id and r.id=p_report_id;
 elsif p_source_type='gpon' then
  select b.id,r.report_date,r.location,i.position_code,i.position_name,
   coalesce(i.note,r.description),i.unit,coalesce(i.approved_quantity,i.quantity),
   coalesce(i.note,r.description),r.submitter_name,r.submitted_by,i.contract_item_id
  into v_book_id,v_entry_date,v_location,v_position_number,v_position_description,
   v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.evo_gpon_report_items i join public.evo_gpon_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  where i.id=p_item_id and r.id=p_report_id;
 elsif p_source_type='text' then
  select b.id,r.work_date,r.location,i.line_no::text,coalesce(nullif(i.item_name,''),i.source_text),
   coalesce(i.dimensions,r.description),coalesce(i.unit,'njësi'),i.quantity,r.description,
   pr.full_name,r.worker_id,null::uuid
  into v_book_id,v_entry_date,v_location,v_position_number,v_position_description,
   v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.evo_project_text_report_items i join public.evo_project_text_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  left join public.profiles pr on pr.id=r.worker_id
  where i.id=p_item_id and r.id=p_report_id;
 else raise exception 'Lloj burimi i panjohur për Librin Ndërtimor.';
 end if;
 if v_book_id is null or v_position_description is null then return; end if;
 insert into public.evo_construction_book_entries(book_id,contract_item_id,entry_date,order_location,position_number,position_description,technical_specification,unit,measurement_a,measurement_b,measurement_note,supervisor_name,created_by,source_report_type,source_report_id,source_item_id)
 values(v_book_id,v_contract_item_id,v_entry_date,v_location,v_position_number,v_position_description,v_technical_specification,coalesce(v_unit,'njësi'),coalesce(v_qty,0),0,v_note,v_supervisor,v_created_by,p_source_type,p_report_id,p_item_id)
 on conflict(source_report_type,source_item_id) do update set
 book_id=excluded.book_id,contract_item_id=excluded.contract_item_id,entry_date=excluded.entry_date,
 order_location=excluded.order_location,position_number=excluded.position_number,
 position_description=excluded.position_description,technical_specification=excluded.technical_specification,
 unit=excluded.unit,measurement_a=excluded.measurement_a,measurement_b=excluded.measurement_b,
 measurement_note=excluded.measurement_note,supervisor_name=excluded.supervisor_name,updated_at=now();
end;
$$;
