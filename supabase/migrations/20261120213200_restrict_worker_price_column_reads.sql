-- Keep contract prices and approved financial snapshots hidden from worker-facing direct table reads.
-- Admins continue to use checked SECURITY DEFINER views; workers retain safe report data.

create or replace function private.evo_admin_list_work_report_items()
returns setof public.work_report_items
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select wi.*
    from public.work_report_items as wi
    order by wi.created_at desc, wi.id asc;
end;
$function$;

create or replace function private.evo_admin_list_gpon_report_items()
returns setof public.evo_gpon_report_items
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select i.*
    from public.evo_gpon_report_items as i
    order by i.created_at desc, i.id asc;
end;
$function$;

create or replace function private.evo_admin_list_project_work_entries()
returns setof public.project_work_entries
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select e.*
    from public.project_work_entries as e
    order by e.created_at desc, e.id asc;
end;
$function$;

create or replace function private.evo_admin_list_work_reports()
returns setof public.work_reports
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select r.*
    from public.work_reports as r
    order by r.created_at desc, r.id asc;
end;
$function$;

revoke all on function private.evo_admin_list_work_report_items() from public, anon, authenticated;
revoke all on function private.evo_admin_list_gpon_report_items() from public, anon, authenticated;
revoke all on function private.evo_admin_list_project_work_entries() from public, anon, authenticated;
revoke all on function private.evo_admin_list_work_reports() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.evo_admin_list_work_report_items() to authenticated;
grant execute on function private.evo_admin_list_gpon_report_items() to authenticated;
grant execute on function private.evo_admin_list_project_work_entries() to authenticated;
grant execute on function private.evo_admin_list_work_reports() to authenticated;
revoke all on function private.evo_admin_list_work_report_items() from public, anon;
grant execute on function private.evo_admin_list_work_report_items() to authenticated;

revoke all on public.evo_admin_work_report_items from anon;
revoke all on public.evo_worker_gpon_report_items from anon;
revoke all on public.evo_worker_project_work_entries from anon;
grant select on public.evo_admin_work_report_items to authenticated;
grant select on public.evo_worker_gpon_report_items to authenticated;
grant select on public.evo_worker_project_work_entries to authenticated;

create or replace view public.evo_admin_work_report_items
with (security_barrier = true, security_invoker = true)
as
select *
from private.evo_admin_list_work_report_items();

create or replace view public.evo_admin_gpon_report_items
with (security_barrier = true, security_invoker = true)
as
select *
from private.evo_admin_list_gpon_report_items();

create or replace view public.evo_admin_project_work_entries
with (security_barrier = true, security_invoker = true)
as
select
  id,
  project_id,
  project_position_id,
  worker_id,
  work_date,
  quantity,
  location,
  note,
  created_at,
  source_report_item_id,
  approved_unit_price_snapshot,
  approved_total_snapshot
from private.evo_admin_list_project_work_entries();

create or replace view public.evo_admin_work_reports
with (security_barrier = true, security_invoker = true)
as
select
  id,
  worker_id,
  project_id,
  report_date,
  description,
  status,
  reviewed_by,
  reviewed_at,
  review_note,
  created_at,
  client_submission_id,
  source_intervention_task_id,
  calculated_total
from private.evo_admin_list_work_reports();

revoke all on public.evo_admin_work_report_items from anon;
revoke all on public.evo_admin_gpon_report_items from anon;
revoke all on public.evo_admin_project_work_entries from anon;
revoke all on public.evo_admin_work_reports from anon;
grant select on public.evo_admin_work_report_items to authenticated;
grant select on public.evo_admin_gpon_report_items to authenticated;
grant select on public.evo_admin_project_work_entries to authenticated;
grant select on public.evo_admin_work_reports to authenticated;

-- Daily work-report prices and contract links are admin-only. Workers retain
-- safe quantity/description reads; admins use the checked view above.
revoke all on table public.work_report_items from anon, authenticated, public;
revoke select (unit_price, contract_item_id)
  on table public.work_report_items from anon, authenticated, public;
grant select (
  id,
  report_id,
  position_id,
  quantity,
  unit,
  description,
  created_at
) on table public.work_report_items to authenticated;

-- Restore safe report-item writes; RLS still limits rows to the owning worker/admin.
-- Financial price and contract columns remain excluded from client writes.
grant insert (report_id, position_id, quantity, unit, description)
  on table public.work_report_items to authenticated;
grant update (report_id, position_id, quantity, unit, description)
  on table public.work_report_items to authenticated;
grant delete on table public.work_report_items to authenticated;

-- GPON item prices and contract links are admin-only. The worker-safe view
-- exposes quantities/descriptions without any financial columns.
revoke select on table public.evo_gpon_report_items from anon, authenticated, public;
revoke select (unit_price, approved_unit_price, contract_item_id)
  on table public.evo_gpon_report_items from anon, authenticated, public;
revoke insert (unit_price, approved_unit_price, contract_item_id),
  update (unit_price, approved_unit_price, contract_item_id)
  on table public.evo_gpon_report_items from anon, authenticated, public;
grant select (
  id,
  report_id,
  position_id,
  position_code,
  position_name,
  category,
  unit,
  quantity,
  note,
  approved_quantity,
  created_at,
  offered_quantity,
  source_report_item_id
) on table public.evo_gpon_report_items to authenticated;

-- Project-work financial snapshots remain readable only through the checked admin view.
-- Workers use evo_worker_project_work_entries, which contains safe non-financial fields.
revoke select on table public.project_work_entries from anon, authenticated, public;
revoke select (approved_unit_price_snapshot, approved_total_snapshot)
  on table public.project_work_entries from anon, authenticated, public;
revoke insert (approved_unit_price_snapshot, approved_total_snapshot),
  update (approved_unit_price_snapshot, approved_total_snapshot)
  on table public.project_work_entries from anon, authenticated, public;
grant select (
  id,
  project_id,
  project_position_id,
  worker_id,
  work_date,
  quantity,
  location,
  note,
  created_at,
  source_report_item_id
) on table public.project_work_entries to authenticated;

-- Preserve operational writes while keeping the two financial snapshots
-- unavailable for worker reads. Existing RLS policies restrict writes to the
-- owning worker or administrator; the financial guard trigger clears/rejects
-- worker-supplied snapshots, while admins may set them for approved closeout.
grant insert (
  project_id,
  project_position_id,
  worker_id,
  work_date,
  quantity,
  location,
  note,
  source_report_item_id,
  approved_unit_price_snapshot,
  approved_total_snapshot
) on table public.project_work_entries to authenticated;
grant update (
  project_id,
  project_position_id,
  worker_id,
  work_date,
  quantity,
  location,
  note,
  source_report_item_id,
  approved_unit_price_snapshot,
  approved_total_snapshot
) on table public.project_work_entries to authenticated;
grant delete on table public.project_work_entries to authenticated;

-- Daily report totals are not visible to workers. Admins read them through the checked view.
revoke select on table public.work_reports from anon, authenticated, public;
revoke select (calculated_total)
  on table public.work_reports from anon, authenticated, public;
revoke insert (calculated_total), update (calculated_total)
  on table public.work_reports from anon, authenticated, public;
grant select (
  id,
  worker_id,
  project_id,
  report_date,
  description,
  status,
  reviewed_by,
  reviewed_at,
  review_note,
  created_at,
  client_submission_id,
  source_intervention_task_id
) on table public.work_reports to authenticated;

-- Restore report creation and workflow updates without exposing calculated_total.
-- Existing RLS policies remain authoritative for worker ownership and admin review.
grant insert (worker_id, project_id, team_id, report_date, description, status,
  reviewed_by, reviewed_at, review_note, client_submission_id, source_intervention_task_id)
  on table public.work_reports to authenticated;
grant update (worker_id, project_id, team_id, report_date, description, status,
  reviewed_by, reviewed_at, review_note, client_submission_id, source_intervention_task_id)
  on table public.work_reports to authenticated;
grant delete on table public.work_reports to authenticated;
