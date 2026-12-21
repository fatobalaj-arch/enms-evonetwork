
alter table public.evo_construction_book_entries
 add column if not exists source_report_type text,
 add column if not exists source_report_id uuid,
 add column if not exists source_item_id uuid;
create unique index if not exists evo_construction_book_entries_source_uidx
 on public.evo_construction_book_entries(source_report_type,source_item_id);

create or replace function private.evo_sync_construction_book_entry(p_source_type text,p_report_id uuid,p_item_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_book_id uuid; v_entry_date date; v_location text; v_position_number text;
 v_position_description text; v_technical_specification text; v_unit text; v_qty numeric;
 v_note text; v_supervisor text; v_created_by uuid; v_contract_item_id uuid;
begin
 if p_source_type='work' then
  select b.id,r.report_date,coalesce(wp.code,wp.name),coalesce(nullif(i.description,''),wp.name,'Pozicion pune'),
   coalesce(wp.description,r.description),i.unit,i.quantity,r.description,pr.full_name,r.worker_id,i.contract_item_id
  into v_book_id,v_entry_date,v_position_number,v_position_description,v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.work_report_items i join public.work_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  left join public.work_positions wp on wp.id=i.position_id left join public.profiles pr on pr.id=r.worker_id
  where i.id=p_item_id and r.id=p_report_id;
 elsif p_source_type='gpon' then
  select b.id,r.report_date,i.position_code,i.position_name,coalesce(i.note,r.description),i.unit,
   coalesce(i.approved_quantity,i.quantity),coalesce(i.note,r.description),r.submitter_name,r.submitted_by,i.contract_item_id
  into v_book_id,v_entry_date,v_position_number,v_position_description,v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.evo_gpon_report_items i join public.evo_gpon_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  where i.id=p_item_id and r.id=p_report_id;
 elsif p_source_type='text' then
  select b.id,r.work_date,i.line_no::text,coalesce(nullif(i.item_name,''),i.source_text),
   coalesce(i.dimensions,r.description),coalesce(i.unit,'njësi'),i.quantity,r.description,pr.full_name,r.worker_id,null::uuid
  into v_book_id,v_entry_date,v_position_number,v_position_description,v_technical_specification,v_unit,v_qty,v_note,v_supervisor,v_created_by,v_contract_item_id
  from public.evo_project_text_report_items i join public.evo_project_text_reports r on r.id=i.report_id and r.status='approved'
  join public.evo_construction_books b on b.project_id=r.project_id
  left join public.profiles pr on pr.id=r.worker_id
  where i.id=p_item_id and r.id=p_report_id;
 else raise exception 'Lloj burimi i panjohur për Librin Ndërtimor.';
 end if;
 if v_book_id is null or v_position_description is null then return; end if;
 insert into public.evo_construction_book_entries(book_id,contract_item_id,entry_date,position_number,position_description,technical_specification,unit,total_measurement,measurement_note,supervisor_name,created_by,source_report_type,source_report_id,source_item_id)
 values(v_book_id,v_contract_item_id,v_entry_date,v_position_number,v_position_description,v_technical_specification,coalesce(v_unit,'njësi'),v_qty,v_note,v_supervisor,v_created_by,p_source_type,p_report_id,p_item_id)
 on conflict(source_report_type,source_item_id) do update set
 book_id=excluded.book_id,contract_item_id=excluded.contract_item_id,entry_date=excluded.entry_date,
 position_number=excluded.position_number,position_description=excluded.position_description,
 technical_specification=excluded.technical_specification,unit=excluded.unit,
 total_measurement=excluded.total_measurement,measurement_note=excluded.measurement_note,
 supervisor_name=excluded.supervisor_name,updated_at=now();
end;
$$;

create or replace function private.evo_sync_construction_book_item_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.evo_sync_construction_book_entry(TG_ARGV[0],new.report_id,new.id);
 return new;
end;
$$;

create or replace function private.evo_sync_construction_book_report_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
declare x record;
begin
 if new.status='approved' then
  if TG_ARGV[0]='work' then
   for x in select id from public.work_report_items where report_id=new.id loop perform private.evo_sync_construction_book_entry('work',new.id,x.id); end loop;
  elsif TG_ARGV[0]='gpon' then
   for x in select id from public.evo_gpon_report_items where report_id=new.id loop perform private.evo_sync_construction_book_entry('gpon',new.id,x.id); end loop;
  elsif TG_ARGV[0]='text' then
   for x in select id from public.evo_project_text_report_items where report_id=new.id loop perform private.evo_sync_construction_book_entry('text',new.id,x.id); end loop;
  end if;
 end if;
 return new;
end;
$$;

drop trigger if exists evo_construction_book_work_item_sync on public.work_report_items;
create trigger evo_construction_book_work_item_sync after insert or update on public.work_report_items
for each row execute function private.evo_sync_construction_book_item_trigger('work');
drop trigger if exists evo_construction_book_work_report_sync on public.work_reports;
create trigger evo_construction_book_work_report_sync after insert or update of status on public.work_reports
for each row execute function private.evo_sync_construction_book_report_trigger('work');

drop trigger if exists evo_construction_book_gpon_item_sync on public.evo_gpon_report_items;
create trigger evo_construction_book_gpon_item_sync after insert or update on public.evo_gpon_report_items
for each row execute function private.evo_sync_construction_book_item_trigger('gpon');
drop trigger if exists evo_construction_book_gpon_report_sync on public.evo_gpon_reports;
create trigger evo_construction_book_gpon_report_sync after insert or update of status on public.evo_gpon_reports
for each row execute function private.evo_sync_construction_book_report_trigger('gpon');

drop trigger if exists evo_construction_book_text_item_sync on public.evo_project_text_report_items;
create trigger evo_construction_book_text_item_sync after insert or update on public.evo_project_text_report_items
for each row execute function private.evo_sync_construction_book_item_trigger('text');
drop trigger if exists evo_construction_book_text_report_sync on public.evo_project_text_reports;
create trigger evo_construction_book_text_report_sync after insert or update of status on public.evo_project_text_reports
for each row execute function private.evo_sync_construction_book_report_trigger('text');
