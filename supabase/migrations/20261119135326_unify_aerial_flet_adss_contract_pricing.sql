create or replace function public.evo_autolink_gpon_line_exact()
returns trigger language plpgsql security definer set search_path=''
as $$
declare
 v_project uuid; v_contract uuid; v_pos uuid; v_item uuid; v_count integer;
 v_name text; v_unit text;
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
 if new.contract_item_id is null
    and (v_unit in ('m','metër','metra','meter','metre'))
    and (
      v_name ~ '^(flet|flat)[[:space:]]*(2|4|8|12)[[:space:]]*(f|fije)$'
      or v_name ~ '^adss[[:space:]]*(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)$'
      or v_name='adss – kapaciteti për verifikim'
    )
    and (coalesce(new.category,'') ilike '%kabllo%' or coalesce(new.category,'') ilike '%flet%' or v_name like 'adss%')
 then
   select count(*),(array_agg(ci.id))[1] into v_count,v_item
   from public.evo_contract_items ci
   where ci.contract_id=v_contract and ci.item_code='32.0'
     and lower(trim(ci.unit)) in ('m','metër','metra','meter','metre');
   if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;
 if new.contract_item_id is null then
   select count(*),(array_agg(ci.id))[1] into v_count,v_item
   from public.evo_contract_items ci
   where ci.contract_id=v_contract and lower(trim(ci.description))=lower(trim(new.position_name))
     and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
       =(case v_unit when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë' else v_unit end);
   if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;
 return new;
end;
$$;

create or replace function public.evo_match_contract_item_for_project_position()
returns trigger language plpgsql security definer set search_path='public'
as $$
declare
 v_contract_id uuid; v_item_id uuid; v_price numeric; v_vat_included boolean;
 v_name text; v_unit text; v_matches integer;
begin
 select p.contract_id into v_contract_id from public.projects p where p.id=new.project_id;
 if v_contract_id is null then return new; end if;
 select coalesce(c.vat_included,false) into v_vat_included from public.evo_contracts c where c.id=v_contract_id;
 v_name:=lower(regexp_replace(trim(coalesce(new.name,'')),'[[:space:]]+',' ','g'));
 v_unit:=lower(trim(coalesce(new.unit,'')));
 v_item_id:=null; v_price:=null;
 if v_unit in ('m','metër','metra','meter','metre')
    and (v_name ~ '^(flet|flat)[[:space:]]*(2|4|8|12)[[:space:]]*(f|fije)$'
      or v_name ~ '^adss[[:space:]]*(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)$'
      or v_name ~ '^shtrirja e kabllos (optike )?ajrore.*')
 then
   select count(*),(array_agg(ci.id))[1],(array_agg(ci.unit_price))[1]
     into v_matches,v_item_id,v_price
   from public.evo_contract_items ci
   where ci.contract_id=v_contract_id and ci.item_code='32.0'
     and lower(trim(ci.unit)) in ('m','metër','metra','meter','metre');
   if v_matches<>1 then v_item_id:=null; v_price:=null; end if;
 else
   if v_name ~ '^adss[[:space:]]*(12|24|48|72)[[:space:]]*f$' then
     select count(*),(array_agg(id))[1],(array_agg(unit_price))[1] into v_matches,v_item_id,v_price
     from public.evo_contract_items where contract_id=v_contract_id and item_code='32.0'
       and lower(trim(unit)) in ('metër','meter','metre','m');
     if v_matches<>1 then v_item_id:=null; v_price:=null; end if;
   end if;
 end if;
 if v_item_id is not null then
   new.contract_item_id:=v_item_id;
   insert into public.project_position_prices(project_position_id,unit_price,price_basis,updated_at)
   values(new.id,v_price,case when v_vat_included then 'with_vat' else 'without_vat' end,now())
   on conflict(project_position_id) do update set unit_price=excluded.unit_price,price_basis=excluded.price_basis,updated_at=now();
 end if;
 return new;
end;
$$;

-- Canonical catalogue entry for aerial cable laying (contract item 32.0).
-- Map only that specific catalogue entry; do not map duct/blowing/indoor cable items.
insert into public.evo_catalog_contract_mappings(catalog_item_id,contract_id,contract_item_id)
select '612763e9-5682-4d99-9f05-44c1930fbc50'::uuid,c.id,ci.id
from public.evo_contracts c
join public.evo_contract_items ci on ci.contract_id=c.id and ci.item_code='32.0'
where not exists (
 select 1 from public.evo_catalog_contract_mappings m
 where m.catalog_item_id='612763e9-5682-4d99-9f05-44c1930fbc50'::uuid
 and m.contract_id=c.id
);

-- Re-run the same database triggers over existing matching records, using the shared rule.
update public.evo_gpon_report_items set position_name=position_name
where position_name ilike 'flet%' or position_name ilike 'flat%' or position_name ilike 'adss%';
update public.project_positions set name=name
where name ilike 'flet%' or name ilike 'flat%' or name ilike 'adss%' or name ilike 'shtrirja e kabllos%';

