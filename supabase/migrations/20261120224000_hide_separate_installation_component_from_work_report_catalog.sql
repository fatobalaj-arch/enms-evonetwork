begin;

-- Position 43.0 is one component of the combined installation tariff 42.0 + 43.0.
-- New installations are billed only by the dedicated installation workflow at EUR 39.50.
-- Keep the original contract item for historical/reference purposes, but remove its
-- standalone work-position option so workers cannot accidentally bill the component
-- again through an ordinary daily work report.

do $migration$
declare
  v_position_id uuid;
  v_updated integer;
begin
  select wp.id into v_position_id
  from public.work_positions wp
  join public.lot4_ferizaj_catalog lc on lc.id = wp.source_catalog_id
  where lc.code = '43'
    and lc.unit = 'konsumator'
    and lc.category = 'Punët ndërtimore dhe profesionale'
    and wp.is_active is true;

  if v_position_id is null then
    raise exception 'The active standalone installation component 43.0 was not found; migration stopped safely.';
  end if;

  if exists (
    select 1
    from public.work_report_items i
    where i.position_id = v_position_id
  ) then
    raise exception 'Historical daily-report lines use position 43.0; migration stopped to preserve review and billing history.';
  end if;

  update public.work_positions
  set is_active = false
  where id = v_position_id
    and is_active is true;

  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'Expected to deactivate exactly one standalone installation component; migration stopped.';
  end if;
end
$migration$;

commit;
