
alter table public.work_positions
  add column if not exists qualification_position_id uuid references public.positions(id) on delete set null;
alter table public.project_positions
  add column if not exists qualification_position_id uuid references public.positions(id) on delete set null;

create index if not exists work_positions_qualification_position_idx
  on public.work_positions(qualification_position_id);
create index if not exists project_positions_qualification_position_idx
  on public.project_positions(qualification_position_id);

-- Keep the qualification catalogue independent from the priced LOT4 contract catalogue.
-- Seed unpriced project positions without assigning a price or contract item.
insert into public.positions(name,category,unit)
select distinct pp.name,coalesce(pp.category,'Pozicion raportimi'),pp.unit
from public.project_positions pp
where pp.contract_item_id is null
  and not exists (
    select 1 from public.positions p
    where lower(trim(p.name))=lower(trim(pp.name))
      and case
        when lower(trim(coalesce(p.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
        when lower(trim(coalesce(p.unit,''))) in ('cop','copë','cope','copa') then 'copë'
        when lower(trim(coalesce(p.unit,''))) in ('m3','m³') then 'm³'
        else lower(trim(coalesce(p.unit,''))) end
      = case
        when lower(trim(coalesce(pp.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
        when lower(trim(coalesce(pp.unit,''))) in ('cop','copë','cope','copa') then 'copë'
        when lower(trim(coalesce(pp.unit,''))) in ('m3','m³') then 'm³'
        else lower(trim(coalesce(pp.unit,''))) end
  );

-- Include used worker positions not yet represented in the qualification catalogue.
insert into public.positions(name,category,unit)
select distinct wp.name,coalesce(wp.category,'Pozicion raportimi'),wp.unit
from public.work_positions wp
join public.work_report_items wi on wi.position_id=wp.id
where wp.unit is not null and btrim(wp.unit)<>''
  and not exists (
    select 1 from public.positions p
    where lower(trim(p.name))=lower(trim(wp.name))
      and case
        when lower(trim(coalesce(p.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
        when lower(trim(coalesce(p.unit,''))) in ('cop','copë','cope','copa') then 'copë'
        when lower(trim(coalesce(p.unit,''))) in ('m3','m³') then 'm³'
        else lower(trim(coalesce(p.unit,''))) end
      = case
        when lower(trim(coalesce(wp.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
        when lower(trim(coalesce(wp.unit,''))) in ('cop','copë','cope','copa') then 'copë'
        when lower(trim(coalesce(wp.unit,''))) in ('m3','m³') then 'm³'
        else lower(trim(coalesce(wp.unit,''))) end
  );

-- Link only unambiguous exact name + normalized-unit matches.
update public.project_positions pp
set qualification_position_id=p.id
from public.positions p
where pp.qualification_position_id is null
  and lower(trim(p.name))=lower(trim(pp.name))
  and case
    when lower(trim(coalesce(p.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
    when lower(trim(coalesce(p.unit,''))) in ('cop','copë','cope','copa') then 'copë'
    when lower(trim(coalesce(p.unit,''))) in ('m3','m³') then 'm³'
    else lower(trim(coalesce(p.unit,''))) end
  = case
    when lower(trim(coalesce(pp.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
    when lower(trim(coalesce(pp.unit,''))) in ('cop','copë','cope','copa') then 'copë'
    when lower(trim(coalesce(pp.unit,''))) in ('m3','m³') then 'm³'
    else lower(trim(coalesce(pp.unit,''))) end;

update public.work_positions wp
set qualification_position_id=p.id
from public.positions p
where wp.qualification_position_id is null
  and wp.unit is not null and btrim(wp.unit)<>''
  and lower(trim(p.name))=lower(trim(wp.name))
  and case
    when lower(trim(coalesce(p.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
    when lower(trim(coalesce(p.unit,''))) in ('cop','copë','cope','copa') then 'copë'
    when lower(trim(coalesce(p.unit,''))) in ('m3','m³') then 'm³'
    else lower(trim(coalesce(p.unit,''))) end
  = case
    when lower(trim(coalesce(wp.unit,''))) in ('m','metër','meter','metre','metra') then 'metër'
    when lower(trim(coalesce(wp.unit,''))) in ('cop','copë','cope','copa') then 'copë'
    when lower(trim(coalesce(wp.unit,''))) in ('m3','m³') then 'm³'
    else lower(trim(coalesce(wp.unit,''))) end;

