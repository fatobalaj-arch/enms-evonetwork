create or replace function public.evo_autolink_gpon_line_exact()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
 v_project uuid; v_contract uuid; v_pos uuid; v_item uuid; v_count integer;
 v_name text; v_unit text; v_target_code text;
begin
 select project_id into v_project from public.evo_gpon_reports where id=new.report_id;
 if v_project is null then raise exception 'Raporti GPON nuk u gjet.'; end if;
 select contract_id into v_contract from public.projects where id=v_project;
 if v_contract is null then return new; end if;
 v_name:=lower(regexp_replace(trim(coalesce(new.position_name,'')),'[[:space:]]+',' ','g'));
 v_unit:=lower(trim(coalesce(new.unit,'')));
 if new.position_id is null then
  select count(*),(array_agg(pp.id))[1] into v_count,v_pos
  from public.project_positions pp
  where pp.project_id=v_project and lower(trim(pp.name))=lower(trim(new.position_name))
    and lower(trim(pp.unit))=v_unit;
  if v_count=1 then new.position_id:=v_pos; end if;
 end if;

 if new.contract_item_id is null and v_unit in ('m','metër','metra','meter','metre')
 and (v_name ~ '^(flet|flat)[[:space:]]*(2|4|8|12)[[:space:]]*(f|fije)$'
   or v_name ~ '^adss[[:space:]]*(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)$'
   or v_name='adss – kapaciteti për verifikim')
 and (coalesce(new.category,'') ilike '%kabllo%' or coalesce(new.category,'') ilike '%flet%' or v_name like 'adss%') then
  v_target_code:='32.0';
 elsif new.contract_item_id is null and v_unit in ('copë','copa','cope')
   and (v_name='fdb' or v_name like 'xhunt %' or v_name like 'xhunt%') then
  v_target_code:='40.0';
 elsif new.contract_item_id is null and v_unit in ('copë','copa','cope')
   and v_name like 'splitter primar%' then
  v_target_code:='36.0';
 elsif new.contract_item_id is null and v_unit in ('m','metër','metra','meter','metre')
   and (v_name like 'kabllo indoor %' or v_name like 'kabllo e brendshme %') then
  v_target_code:='31.1';
 end if;

 if new.contract_item_id is null and v_target_code is not null then
  select count(*),(array_agg(ci.id))[1] into v_count,v_item
  from public.evo_contract_items ci
  where ci.contract_id=v_contract and ci.item_code=v_target_code
   and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër'
     when 'meter' then 'metër' when 'metre' then 'metër'
     when 'copë' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
   =(case v_unit when 'm' then 'metër' when 'metra' then 'metër'
     when 'meter' then 'metër' when 'metre' then 'metër'
     when 'copa' then 'copë' when 'cope' then 'copë' else v_unit end);
  if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;

 if new.contract_item_id is null then
  select count(*),(array_agg(ci.id))[1] into v_count,v_item
  from public.evo_contract_items ci
  where ci.contract_id=v_contract and lower(trim(ci.description))=lower(trim(new.position_name))
  and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër'
    when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë'
    else lower(trim(ci.unit)) end)
   =(case v_unit when 'm' then 'metër' when 'metra' then 'metër'
    when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë'
    else v_unit end);
  if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;
 return new;
end;
$function$;

update public.evo_gpon_report_items
set contract_item_id=contract_item_id
where report_id in (select id from public.evo_gpon_reports where status='approved');
