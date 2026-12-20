-- Allow free-text worker reports to be stored before the project/location is certain.
-- Assignment and approval remain administrator-controlled and contract-safe.

alter table public.work_reports
  alter column project_id drop not null;

create or replace function public.evo_validate_work_report_assignment()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.project_id is null then
    if new.project_subproject_id is not null then
      raise exception 'Raporti nuk mund të ketë lokacion pa projekt.'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.project_subproject_id is not null and not exists (
    select 1
    from public.evo_project_subprojects s
    where s.id = new.project_subproject_id
      and s.project_id = new.project_id
  ) then
    raise exception 'Lokacioni i raportit nuk i përket projektit të zgjedhur.'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

revoke all on function public.evo_validate_work_report_assignment() from public, anon, authenticated;

drop trigger if exists evo_validate_work_report_assignment on public.work_reports;
create trigger evo_validate_work_report_assignment
  before insert or update of project_id, project_subproject_id
  on public.work_reports
  for each row
  execute function public.evo_validate_work_report_assignment();

create or replace function public.evo_block_unresolved_report_intelligence()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_unresolved integer := 0;
  v_active_subprojects integer := 0;
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    if new.project_id is null then
      raise exception 'Raporti nuk mund të miratohet pa projekt të caktuar.'
        using errcode = '23514';
    end if;

    select count(*) into v_active_subprojects
    from public.evo_project_subprojects s
    where s.project_id = new.project_id
      and s.is_active is true;

    if v_active_subprojects > 0 and new.project_subproject_id is null then
      raise exception 'Raporti nuk mund të miratohet pa lokacion/nënprojekt të caktuar.'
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

drop trigger if exists evo_block_unresolved_intelligence_before_approval on public.work_reports;
create trigger evo_block_unresolved_intelligence_before_approval
  before update of status on public.work_reports
  for each row
  execute function public.evo_block_unresolved_report_intelligence();
