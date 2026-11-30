
insert into public.positions(name,category,unit)
select distinct pp.name,coalesce(pp.category,'Pozicion raportimi'),pp.unit
from public.project_positions pp
where pp.qualification_position_id is null
  and pp.unit is not null and btrim(pp.unit)<>''
  and not exists (
    select 1 from public.positions p
    where lower(trim(p.name))=lower(trim(pp.name))
      and lower(trim(coalesce(p.unit,'')))=lower(trim(coalesce(pp.unit,'')))
  );

update public.project_positions pp
set qualification_position_id=p.id
from public.positions p
where pp.qualification_position_id is null
  and lower(trim(p.name))=lower(trim(pp.name))
  and lower(trim(coalesce(p.unit,'')))=lower(trim(coalesce(pp.unit,'')));

