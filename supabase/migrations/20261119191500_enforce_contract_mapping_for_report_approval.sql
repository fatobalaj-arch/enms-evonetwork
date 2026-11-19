-- Prevent priced-but-unmapped work report lines from being approved as contract realization.
-- Existing approved historical rows are preserved; this guard applies only to future approval transitions.
do $$
declare
  v_definition text;
  v_old text := 'where coalesce(wp.source_catalog_id is not null,false) and mcount.n>1';
  v_new text := 'where wp.source_catalog_id is null or coalesce(mcount.n,0)<>1';
begin
  v_definition := pg_get_functiondef(
    'public.evo_complete_intervention_report(uuid,uuid,uuid,text,jsonb)'::regprocedure
  );
  if position(v_old in v_definition)=0 then
    raise exception 'Expected intervention mapping guard was not found; migration stopped without changing the function.';
  end if;
  execute replace(v_definition,v_old,v_new);
end
$$;

create or replace function public.evo_guard_work_report_contract_mapping()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_invalid integer := 0;
begin
  if new.status='approved' and old.status is distinct from new.status then
    select wr.project_id into v_project_id
    from public.work_reports wr
    where wr.id=new.id;

    select p.contract_id into v_contract_id
    from public.projects p
    where p.id=v_project_id;

    if v_contract_id is null then
      raise exception 'Projekti nuk ka kontratë të lidhur; raporti nuk mund të aprovohet.';
    end if;

    select count(*) into v_invalid
    from public.work_report_items i
    left join public.work_positions wp on wp.id=i.position_id
    left join lateral (
      select
        count(*) as matches,
        (array_agg(ci.id))[1] as contract_item_id,
        min(ci.unit_price) as unit_price
      from public.evo_catalog_contract_mappings m
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where m.catalog_item_id=wp.source_catalog_id
        and m.contract_id=v_contract_id
        and (case lower(trim(coalesce(ci.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(ci.unit,''))) end)
        = (case lower(trim(coalesce(wp.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(wp.unit,''))) end)
        and (case lower(trim(coalesce(ci.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(ci.unit,''))) end)
        = (case lower(trim(coalesce(i.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(i.unit,''))) end)
    ) matched on true
    where i.report_id=new.id
      and (
        wp.id is null
        or wp.source_catalog_id is null
        or coalesce(matched.matches,0)<>1
        or i.contract_item_id is distinct from matched.contract_item_id
        or i.unit_price is distinct from matched.unit_price
      );

    if v_invalid>0 then
      raise exception 'Raporti ka % pozicione pa lidhje unike me kontratën ose me çmim kontraktual. Korrigjo katalogun para aprovimit.',v_invalid;
    end if;
  end if;

  return new;
end
$function$;

drop trigger if exists aaa_evo_work_report_contract_mapping_guard on public.work_reports;
create trigger aaa_evo_work_report_contract_mapping_guard
before update of status on public.work_reports
for each row
execute function public.evo_guard_work_report_contract_mapping();

revoke all on function public.evo_guard_work_report_contract_mapping() from public, anon, authenticated;
