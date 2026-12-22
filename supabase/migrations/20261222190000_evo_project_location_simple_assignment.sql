-- EVO uses a single project with a plain-text work location.
-- Keep legacy subproject rows and foreign keys for historical records, but do not
-- require a legacy subproject assignment before approving a daily report.

create or replace function public.evo_block_unresolved_report_intelligence()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_unresolved integer := 0;
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    if new.project_id is null then
      raise exception 'Raporti nuk mund të miratohet pa projekt të caktuar.'
        using errcode = '23514';
    end if;

    select count(*) into v_unresolved
    from public.evo_work_report_intelligence_items i
    where i.report_id = new.id
      and i.match_status = 'needs_review';

    if v_unresolved > 0 then
      raise exception 'Raporti ka % rreshta që kërkojnë klasifikim. Zgjidhi para miratimit.', v_unresolved
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;
