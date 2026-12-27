-- Admin-only plain-text work report archive with immutable edit/delete history.
create table if not exists public.evo_work_report_edit_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null,
  action text not null check (action in ('edited','deleted')),
  previous_description text,
  new_description text,
  actor_id uuid references public.profiles(id) on delete set null,
  report_snapshot jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.evo_work_report_edit_history enable row level security;
revoke all on table public.evo_work_report_edit_history from anon, authenticated;
grant select on table public.evo_work_report_edit_history to authenticated;
drop policy if exists evo_work_report_edit_history_admin_read on public.evo_work_report_edit_history;
create policy evo_work_report_edit_history_admin_read
  on public.evo_work_report_edit_history for select to authenticated
  using ((select private.is_admin()));

-- Workers may submit reports, but may not read, edit, or delete any report record.
drop policy if exists reports_read on public.work_reports;
create policy reports_read on public.work_reports for select to authenticated
  using ((select private.is_admin()));

drop policy if exists reports_update on public.work_reports;
create policy reports_update on public.work_reports for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Structured report details are no longer part of worker reporting.
drop policy if exists report_items_read on public.work_report_items;
create policy report_items_read on public.work_report_items for select to authenticated
  using ((select private.is_admin()));

drop policy if exists report_items_insert on public.work_report_items;
create policy report_items_insert on public.work_report_items for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists report_items_update on public.work_report_items;
create policy report_items_update on public.work_report_items for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists report_items_delete on public.work_report_items;
create policy report_items_delete on public.work_report_items for delete to authenticated
  using ((select private.is_admin()));

-- The legacy worker-facing views remain compatible but intentionally return no report data.
create or replace function private.evo_worker_list_work_reports()
returns setof public.work_reports
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_worker_id uuid := (select auth.uid());
begin
  if v_worker_id is null or not exists (
    select 1 from public.profiles p
    where p.id = v_worker_id and p.role = 'worker' and p.is_active is true
  ) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query select r.* from public.work_reports r where false;
end;
$function$;

create or replace function private.evo_worker_list_work_report_items()
returns table(id uuid, report_id uuid, position_id uuid, quantity numeric, unit text, description text, created_at timestamptz)
language sql
stable
security definer
set search_path to ''
as $function$
  select i.id, i.report_id, i.position_id, i.quantity, i.unit, i.description, i.created_at
  from public.work_report_items i
  where false;
$function$;
