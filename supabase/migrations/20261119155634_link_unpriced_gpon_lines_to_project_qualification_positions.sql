
with missing as (
  select distinct gr.project_id,
         case when upper(trim(gi.position_name))='KAPSE FLAT' then 'KAPSE FLAT'
              when upper(trim(gi.position_name))='FUNDORE' then 'Fundore'
              else trim(gi.position_name) end as name,
         coalesce(nullif(trim(gi.category),''),'Pozicion raportimi') as category,
         trim(gi.unit) as unit
  from public.evo_gpon_report_items gi
  join public.evo_gpon_reports gr on gr.id=gi.report_id
  where gr.status='approved'
    and gi.contract_item_id is null
    and gi.position_id is null
)
insert into public.project_positions
  (project_id, name, category, unit, planned_quantity, sort_order, is_active, source_catalog_id, contract_item_id)
select m.project_id,m.name,m.category,m.unit,null,
       coalesce((select max(pp.sort_order)+1 from public.project_positions pp where pp.project_id=m.project_id),1),
       true,null,null
from missing m
where not exists (
  select 1 from public.project_positions pp
  where pp.project_id=m.project_id
    and lower(trim(pp.name))=lower(trim(m.name))
    and lower(trim(pp.unit))=lower(trim(m.unit))
);

update public.project_positions pp
set name='FUNDORE',category='Fundore'
where pp.project_id='e047440d-f683-40c8-9922-662f6a185c93'
  and lower(trim(pp.name))='fundore';

update public.evo_gpon_report_items gi
set position_id=pp.id
from public.evo_gpon_reports gr, public.project_positions pp
where gr.id=gi.report_id
  and pp.project_id=gr.project_id
  and lower(trim(pp.name))=lower(trim(gi.position_name))
  and lower(trim(pp.unit))=lower(trim(gi.unit))
  and gi.contract_item_id is null
  and (gi.position_id is null or gi.position_id<>pp.id);

