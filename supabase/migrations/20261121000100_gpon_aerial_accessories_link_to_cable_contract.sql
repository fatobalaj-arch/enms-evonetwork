-- Keep GPON aerial accessories attached to the aerial-cable contract line.
-- The follow-up pricing trigger recognizes these names as included accessories
-- and deliberately leaves unit_price NULL to prevent a second charge.
begin;

do $$
declare
  v_definition text;
  v_old text;
  v_new text;
begin
  v_definition := pg_get_functiondef('public.evo_autolink_gpon_line_exact()'::regprocedure);
  v_old := $old$
 v_unit:=lower(trim(coalesce(new.unit,'')));
 if new.position_id is null then
$old$;
  v_new := $new$
 v_unit:=lower(trim(coalesce(new.unit,'')));
 if new.contract_item_id is null and v_unit in ('copë','copa','cope')
   and upper(trim(coalesce(new.position_name,''))) in ('FUNDORE','KAPSE FLAT','PAJISJE ANKORUESE ADSS','PAJISJE ANKORUESE PËR FLET') then
  select count(*),(array_agg(ci.id))[1] into v_count,v_item
  from public.evo_contract_items ci
  where ci.contract_id=v_contract and ci.item_code='32.0';
  if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;
 if new.position_id is null then
$new$;

  if position(v_old in v_definition)=0 then
    raise exception 'GPON exact-link trigger differs from the audited definition; migration stopped safely.';
  end if;
  execute replace(v_definition,v_old,v_new);
end $$;

commit;
