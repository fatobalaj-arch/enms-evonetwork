create or replace function public.evo_sync_work_report_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report_id uuid;
  v_project_id uuid;
  v_contract_id uuid;
  v_item record;
  v_line_id uuid;
  v_qty numeric;
  v_unit text;
  v_item_id uuid;
  v_item_code text;
  v_description text;
  v_contract_unit text;
  v_price numeric;
  v_status text;
begin
  if tg_table_name = 'work_reports' then
    v_report_id := new.id;
    if new.status <> 'approved' then
      update public.evo_billing_entries
         set billing_status='void', voided_at=coalesce(voided_at,now())
       where source_module='work_report'
         and source_record_id=v_report_id
         and billing_status='posted';
      return new;
    end if;

    select r.project_id,p.contract_id into v_project_id,v_contract_id
      from public.work_reports r
      join public.projects p on p.id=r.project_id
     where r.id=v_report_id;
    if v_project_id is null or v_contract_id is null then
      raise exception 'Raporti nuk mund të faturohet pa projekt dhe kontratë.';
    end if;

    for v_item in
      select i.id,i.quantity,i.unit,i.contract_item_id
        from public.work_report_items i
       where i.report_id=v_report_id
    loop
      v_line_id:=v_item.id;
      v_qty:=v_item.quantity;
      v_unit:=v_item.unit;
      v_item_id:=v_item.contract_item_id;

      if v_item_id is null or v_qty is null or v_qty<=0 then
        update public.evo_billing_entries
           set billing_status='void',voided_at=coalesce(voided_at,now())
         where source_module='work_report' and source_record_id=v_report_id
           and source_line_key=v_line_id::text and billing_status='posted';
        continue;
      end if;

      select ci.item_code,ci.description,ci.unit,ci.unit_price
        into v_item_code,v_description,v_contract_unit,v_price
        from public.evo_contract_items ci
       where ci.id=v_item_id and ci.contract_id=v_contract_id;

      if not found then
        raise exception 'Pozicioni kontraktual i raportit nuk i përket kontratës së projektit.';
      end if;

      if (case lower(trim(coalesce(v_unit,'')))
            when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
            when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
            else lower(trim(coalesce(v_unit,''))) end)
         <> (case lower(trim(coalesce(v_contract_unit,'')))
            when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
            when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
            else lower(trim(coalesce(v_contract_unit,''))) end) then
        raise exception 'Njësia e raportit nuk përputhet me njësinë e kontratës.';
      end if;

      insert into public.evo_billing_entries
        (source_module,source_record_id,source_line_key,project_id,contract_id,
         contract_item_id,item_code,description_snapshot,unit_snapshot,quantity,
         unit_price_snapshot,billing_status,posted_at,voided_at)
      values
        ('work_report',v_report_id,v_line_id::text,v_project_id,v_contract_id,
         v_item_id,v_item_code,v_description,v_contract_unit,v_qty,
         v_price,'posted',now(),null)
      on conflict (source_module,source_record_id,source_line_key)
      do update set
        project_id=excluded.project_id,
        contract_id=excluded.contract_id,
        contract_item_id=excluded.contract_item_id,
        item_code=excluded.item_code,
        description_snapshot=excluded.description_snapshot,
        unit_snapshot=excluded.unit_snapshot,
        quantity=excluded.quantity,
        unit_price_snapshot=excluded.unit_price_snapshot,
        billing_status='posted',
        posted_at=case when public.evo_billing_entries.billing_status='posted'
                       then public.evo_billing_entries.posted_at else now() end,
        voided_at=null;
    end loop;
    return new;
  end if;

  if tg_op='DELETE' then
    update public.evo_billing_entries
       set billing_status='void',voided_at=coalesce(voided_at,now())
     where source_module='work_report'
       and source_record_id=old.report_id
       and source_line_key=old.id::text
       and billing_status='posted';
    return old;
  end if;

  if tg_op='UPDATE' and old.report_id is distinct from new.report_id then
    update public.evo_billing_entries
       set billing_status='void',voided_at=coalesce(voided_at,now())
     where source_module='work_report'
       and source_record_id=old.report_id
       and source_line_key=old.id::text
       and billing_status='posted';
  end if;

  v_report_id:=new.report_id;
  select r.status,r.project_id,p.contract_id
    into v_status,v_project_id,v_contract_id
    from public.work_reports r
    join public.projects p on p.id=r.project_id
   where r.id=v_report_id;

  if v_status is distinct from 'approved' then
    update public.evo_billing_entries
       set billing_status='void',voided_at=coalesce(voided_at,now())
     where source_module='work_report'
       and source_record_id=v_report_id
       and source_line_key=new.id::text
       and billing_status='posted';
    return new;
  end if;

  if new.contract_item_id is null or new.quantity is null or new.quantity<=0 then
    update public.evo_billing_entries
       set billing_status='void',voided_at=coalesce(voided_at,now())
     where source_module='work_report'
       and source_record_id=v_report_id
       and source_line_key=new.id::text
       and billing_status='posted';
    return new;
  end if;

  select ci.item_code,ci.description,ci.unit,ci.unit_price
    into v_item_code,v_description,v_contract_unit,v_price
    from public.evo_contract_items ci
   where ci.id=new.contract_item_id and ci.contract_id=v_contract_id;

  if not found then
    raise exception 'Pozicioni kontraktual i raportit nuk i përket kontratës së projektit.';
  end if;

  if (case lower(trim(coalesce(new.unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(new.unit,''))) end)
     <> (case lower(trim(coalesce(v_contract_unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(v_contract_unit,''))) end) then
    raise exception 'Njësia e raportit nuk përputhet me njësinë e kontratës.';
  end if;

  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,
     contract_item_id,item_code,description_snapshot,unit_snapshot,quantity,
     unit_price_snapshot,billing_status,posted_at,voided_at)
  values
    ('work_report',v_report_id,new.id::text,v_project_id,v_contract_id,
     new.contract_item_id,v_item_code,v_description,v_contract_unit,new.quantity,
     v_price,'posted',now(),null)
  on conflict (source_module,source_record_id,source_line_key)
  do update set
    project_id=excluded.project_id,
    contract_id=excluded.contract_id,
    contract_item_id=excluded.contract_item_id,
    item_code=excluded.item_code,
    description_snapshot=excluded.description_snapshot,
    unit_snapshot=excluded.unit_snapshot,
    quantity=excluded.quantity,
    unit_price_snapshot=excluded.unit_price_snapshot,
    billing_status='posted',
    posted_at=case when public.evo_billing_entries.billing_status='posted'
                   then public.evo_billing_entries.posted_at else now() end,
    voided_at=null;

  return new;
end;
$$;

revoke all on function public.evo_sync_work_report_billing() from public, anon, authenticated;

drop trigger if exists evo_work_reports_sync_billing on public.work_reports;
create trigger evo_work_reports_sync_billing
after insert or update of status on public.work_reports
for each row execute function public.evo_sync_work_report_billing();

drop trigger if exists evo_work_report_items_sync_billing on public.work_report_items;
create trigger evo_work_report_items_sync_billing
after insert or update or delete on public.work_report_items
for each row execute function public.evo_sync_work_report_billing();

-- Idempotent backfill for already approved reports.
do $$
declare r record;
begin
  for r in select id from public.work_reports where status='approved' order by report_date,id
  loop
    update public.work_reports set status='approved' where id=r.id;
  end loop;
end $$;
