begin;

-- Normalize the Rahovica source report without relying on generated catalog UUIDs.
-- Resolve catalog links by project + canonical name + unit so this migration
-- works both on the live database and on a clean replay with different UUIDs.
do $$
declare
  v_kapse_id uuid;
  v_joint72_id uuid;
  v_fundore_id uuid;
  v_anchor_id uuid;
begin
  select id into v_kapse_id
  from public.project_positions
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and lower(btrim(name))='kapse flat'
    and lower(btrim(unit))='copë'
  order by created_at,id
  limit 1;

  select id into v_joint72_id
  from public.project_positions
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and lower(btrim(name))='xhunt 72f'
    and lower(btrim(unit))='copë'
  order by created_at,id
  limit 1;

  select id into v_fundore_id
  from public.project_positions
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and lower(btrim(name))='fundore'
    and lower(btrim(unit))='copë'
  order by created_at,id
  limit 1;

  select id into v_anchor_id
  from public.project_positions
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and lower(btrim(name))='shtrënguese adss nga posta'
    and lower(btrim(unit))='copë'
  order by created_at,id
  limit 1;

  update public.project_positions
  set name='Fundore',
      category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
      unit='copë',
      updated_at=now()
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and upper(btrim(name))='FUNDORE'
    and lower(btrim(unit))='copë';

  update public.project_positions
  set name='Shtrënguese ADSS nga Posta',
      category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
      unit='copë',
      updated_at=now()
  where project_id='e047440d-f683-40c8-9922-662f6a185c93'
    and lower(btrim(name))='adss nga posta – metrazhi i panjohur';

  update public.evo_gpon_report_items
  set position_id=coalesce(v_kapse_id,position_id),
      category='Pajisje ankoruese dhe përforcuese të rrjetit ajror'
  where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4'
    and upper(btrim(position_name))='KAPSE FLAT';

  update public.evo_gpon_report_items
  set position_id=coalesce(v_joint72_id,position_id),
      category='Xhunta',
      unit='copë'
  where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4'
    and lower(replace(btrim(position_name),'ë','e'))='xhunt 72f'
    and lower(category) in ('joint','xhunt');

  update public.evo_gpon_report_items
  set position_id=coalesce(v_anchor_id,position_id),
      position_name='Shtrënguese ADSS nga Posta',
      category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
      unit='copë'
  where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4'
    and lower(btrim(position_name))='adss nga posta – metrazhi i panjohur';

  -- Keep the two original 10-piece Fundore source lines. Do not add another
  -- 20-piece aggregate when an uppercase/lowercase alias already exists.
  update public.evo_gpon_report_items
  set position_id=coalesce(v_fundore_id,position_id),
      position_name='Fundore',
      category='Pajisje ankoruese dhe përforcuese të rrjetit ajror',
      unit='copë'
  where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4'
    and upper(btrim(position_name))='FUNDORE'
    and lower(btrim(unit))='copë';

  if v_fundore_id is not null and not exists (
    select 1 from public.evo_gpon_report_items
    where report_id='182713d9-566a-469e-8f66-ce005cbe7ac4'
      and upper(btrim(position_name))='FUNDORE'
      and lower(btrim(unit))='copë'
  ) then
    insert into public.evo_gpon_report_items
      (report_id,position_id,position_code,position_name,category,unit,quantity,note)
    values
      ('182713d9-566a-469e-8f66-ce005cbe7ac4',v_fundore_id,null,'Fundore',
       'Pajisje ankoruese dhe përforcuese të rrjetit ajror','copë',20,
       'Data burimore: 2026-10-15 | Lokacioni: Rahovicë–Pojat | Statusi burimor: completed | Referencat: WA-20261015-RHVP-ADSS18 dhe WA-20261015-RHVP-FLET12 | Detaje: 10 fundore në raportin ADSS 18F dhe 10 fundore në raportin Flet 12F. Pozicion i ndarë nga metrazhi i kabllove sipas klasifikimit të projektit.');
  end if;
end;
$$;

commit;
