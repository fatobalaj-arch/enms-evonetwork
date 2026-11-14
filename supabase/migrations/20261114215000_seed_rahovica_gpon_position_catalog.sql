with source_positions as (
 select distinct
  item_name as name,
  case category
   when 'cable' then 'Kabllo'
   when 'joint' then 'Xhunta'
   when 'splice' then 'Spajsime'
   when 'fdb' then 'FDB'
   when 'ftb' then 'FTB'
   when 'splitter' then 'Splitter'
   else 'Punë infrastrukturore'
  end as category,
  case when unit in ('xhunta','xhuntë') then 'copë' else unit end as unit
 from public.evo_gpon_expansion_records
 where project_id='e047440d-f683-40c8-9922-662f6a185c93'
  and unit not in ('status','punë','shtrënguese')
  and item_name not ilike 'Statusi i segmentit%'
  and item_name not ilike 'Verifikimi i punëve%'
), missing as (
 select s.* from source_positions s
 where not exists (
  select 1 from public.project_positions p
  where p.project_id='e047440d-f683-40c8-9922-662f6a185c93'
   and lower(p.name)=lower(s.name)
   and lower(p.unit)=lower(s.unit)
 )
), numbered as (
 select *,row_number() over(order by category,name) rn from missing
)
insert into public.project_positions(project_id,code,name,category,unit,planned_quantity,sort_order,is_active)
select 'e047440d-f683-40c8-9922-662f6a185c93',null,name,category,unit,null,100+rn,true from numbered;
