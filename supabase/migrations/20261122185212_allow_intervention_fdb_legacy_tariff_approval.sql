-- Keep the narrow legacy FDB tariff path consistent with intervention completion.
-- This exception applies only to intervention-linked work reports, never ordinary
-- daily reports or arbitrary unmapped positions. It does not alter existing rows.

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
        or (
          not (
            wp.source_catalog_id is null
            and lower(btrim(wp.name))='fdb'
            and lower(trim(wp.unit)) in ('copë','cope','cop','copa')
            and lower(trim(i.unit)) in ('copë','cope','cop','copa')
            and i.contract_item_id is null
            and i.unit_price=2.10::numeric
            and exists (
              select 1 from public.work_reports wr
              where wr.id=i.report_id
                and wr.source_intervention_task_id is not null
            )
          )
          and (
            wp.source_catalog_id is null
            or coalesce(matched.matches,0)<>1
            or i.contract_item_id is distinct from matched.contract_item_id
            or i.unit_price is distinct from matched.unit_price
          )
        )
      );

    if v_invalid>0 then
      raise exception 'Raporti ka % pozicione pa lidhje unike me kontratën ose me çmim kontraktual. Korrigjo katalogun para aprovimit.',v_invalid;
    end if;
  end if;

  return new;
end
$function$;

revoke all on function public.evo_guard_work_report_contract_mapping() from public, anon, authenticated;

