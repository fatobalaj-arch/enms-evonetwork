
update public.project_positions pp
set contract_item_id=gi.contract_item_id
from public.evo_gpon_report_items gi
join public.evo_gpon_reports gr on gr.id=gi.report_id
where gr.status='approved'
  and gi.contract_item_id is not null
  and pp.project_id=gr.project_id
  and lower(trim(pp.name))=lower(trim(gi.position_name))
  and lower(trim(pp.unit))=lower(trim(gi.unit))
  and pp.contract_item_id is null;

with missing as (
  select distinct on (gr.project_id,lower(trim(gi.position_name)),lower(trim(gi.unit)))
         gr.project_id,trim(gi.position_name) name,
         coalesce(nullif(trim(gi.category),''),'Pozicion raportimi') category,
         trim(gi.unit) unit,gi.contract_item_id
  from public.evo_gpon_report_items gi
  join public.evo_gpon_reports gr on gr.id=gi.report_id
  where gr.status='approved'
    and gi.position_id is null
  order by gr.project_id,lower(trim(gi.position_name)),lower(trim(gi.unit)),(gi.contract_item_id is not null) desc
)
insert into public.project_positions
  (project_id,name,category,unit,planned_quantity,sort_order,is_active,source_catalog_id,contract_item_id)
select m.project_id,m.name,m.category,m.unit,null,
       coalesce((select max(pp.sort_order)+1 from public.project_positions pp where pp.project_id=m.project_id),1),
       true,null,m.contract_item_id
from missing m
where not exists (
  select 1 from public.project_positions pp
  where pp.project_id=m.project_id
    and lower(trim(pp.name))=lower(trim(m.name))
    and lower(trim(pp.unit))=lower(trim(m.unit))
);

update public.evo_gpon_report_items gi
set position_id=pp.id
from public.evo_gpon_reports gr, public.project_positions pp
where gr.id=gi.report_id
  and pp.project_id=gr.project_id
  and lower(trim(pp.name))=lower(trim(gi.position_name))
  and lower(trim(pp.unit))=lower(trim(gi.unit))
  and gi.position_id is null;

update public.project_positions pp
set qualification_position_id=p.id
from public.positions p
where pp.qualification_position_id is null
  and lower(trim(p.name))=lower(trim(pp.name))
  and lower(trim(coalesce(p.unit,'')))=lower(trim(coalesce(pp.unit,'')));

