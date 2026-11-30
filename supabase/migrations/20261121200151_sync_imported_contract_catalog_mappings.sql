-- Extend Excel contract import: rebuild only exact catalog-to-contract links for the new version.
-- Historical report/billing rows are intentionally not rewritten.
create or replace function public.evo_import_contract_and_activate(
  p_contract jsonb,
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_item_count integer;
  v_projects_updated integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Vetëm administratori mund të importojë kontrata.';
  end if;
  if jsonb_typeof(p_contract) <> 'object'
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Të dhënat e kontratës ose lista e pozicioneve nuk janë të vlefshme.';
  end if;
  if nullif(trim(p_contract->>'client_name'),'') is null
     or nullif(trim(p_contract->>'title'),'') is null
     or nullif(trim(p_contract->>'contract_code'),'') is null then
    raise exception 'Klienti, emri dhe kodi i kontratës janë të detyrueshëm.';
  end if;
  if exists(select 1 from public.evo_contracts where lower(contract_code)=lower(trim(p_contract->>'contract_code'))) then
    raise exception 'Ekziston kontratë me këtë kod; përdor kod unik.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(item_code text,description text,unit text,unit_price numeric)
    where nullif(trim(x.item_code),'') is null or nullif(trim(x.description),'') is null
       or nullif(trim(x.unit),'') is null or x.unit_price is null or x.unit_price<0
  ) then
    raise exception 'Çdo pozicion duhet të ketë kod, përshkrim, njësi dhe çmim të vlefshëm.';
  end if;
  if exists (
    select lower(trim(x.item_code)) from jsonb_to_recordset(p_items) as x(item_code text)
    group by lower(trim(x.item_code)) having count(*)>1
  ) then
    raise exception 'Excel përmban kode pozicionesh të përsëritura.';
  end if;

  insert into public.evo_contracts
    (contract_code,title,client_name,category,source_file,contract_total_gross,currency,vat_included,status)
  values
    (trim(p_contract->>'contract_code'),trim(p_contract->>'title'),trim(p_contract->>'client_name'),
     'Punët ndërtimore dhe profesionale',nullif(trim(p_contract->>'source_file'),''),
     nullif(p_contract->>'contract_total_gross','')::numeric,'EUR',
     coalesce((p_contract->>'vat_included')::boolean,true),'active')
  returning id into v_contract_id;

  insert into public.evo_contract_items
    (contract_id,item_code,position_no,description,specification,unit,estimated_quantity,unit_price)
  select v_contract_id,trim(x.item_code),nullif(trim(x.position_no),''),trim(x.description),
         nullif(trim(x.specification),''),trim(x.unit),
         nullif(x.estimated_quantity,'')::numeric,x.unit_price
  from jsonb_to_recordset(p_items) as x(
    item_code text,position_no text,description text,specification text,
    unit text,estimated_quantity text,unit_price numeric
  );
  get diagnostics v_item_count = row_count;

  -- Exact code + unit match only. Unmatched and ambiguous work stays unlinked/unpriced.
  insert into public.evo_catalog_contract_mappings(catalog_item_id,contract_id,contract_item_id)
  select c.id,v_contract_id,ci.id
  from public.lot4_ferizaj_catalog c
  join public.evo_contract_items ci
    on ci.contract_id=v_contract_id
   and regexp_replace(lower(trim(ci.item_code)),'\\.0$','')=regexp_replace(lower(trim(c.code)),'\\.0$','')
   and lower(trim(ci.unit))=lower(trim(c.unit))
  where c.category='Punët ndërtimore dhe profesionale'
  on conflict(catalog_item_id,contract_id)
  do update set contract_item_id=excluded.contract_item_id,updated_at=now();

  update public.project_positions pp
     set contract_item_id=m.contract_item_id,updated_at=now()
    from public.evo_catalog_contract_mappings m
   where m.catalog_item_id=pp.source_catalog_id
     and m.contract_id=v_contract_id
     and pp.project_id in(select id from public.projects where status='active');

  update public.project_position_prices px
     set unit_price=ci.unit_price,updated_at=now()
    from public.project_positions pp
    join public.evo_catalog_contract_mappings m on m.catalog_item_id=pp.source_catalog_id
       and m.contract_id=v_contract_id
    join public.evo_contract_items ci on ci.id=m.contract_item_id
   where px.project_position_id=pp.id
     and pp.project_id in(select id from public.projects where status='active');

  perform public.evo_set_default_contract(v_contract_id,coalesce(nullif(trim(p_note),''),'Importim i kontratës nga Excel'));
  select count(*) into v_projects_updated from public.projects where status='active' and contract_id=v_contract_id;
  return jsonb_build_object('success',true,'contract_id',v_contract_id,'items_imported',v_item_count,'projects_updated',v_projects_updated);
end;
$$;

revoke all on function public.evo_import_contract_and_activate(jsonb,jsonb,text) from public,anon;
grant execute on function public.evo_import_contract_and_activate(jsonb,jsonb,text) to authenticated;

