-- EVO: monthly work reset with permanent archive.
begin;

create table if not exists public.work_reports_archive (
  id uuid primary key default gen_random_uuid(),
  period_label text not null,
  report_count integer not null default 0,
  item_count integer not null default 0,
  archived_by uuid not null,
  archived_at timestamptz not null default now(),
  archive_data jsonb not null
);

alter table public.work_reports_archive enable row level security;
revoke all on public.work_reports_archive from anon, authenticated;

create or replace function public.evo_reset_work_reports(p_period_label text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_report_count integer := 0;
  v_item_count integer := 0;
  v_data jsonb;
  v_period text := left(trim(coalesce(p_period_label, 'Mbyllje mujore')), 80);
begin
  if v_admin is null or not exists (
    select 1 from public.profiles
    where id = v_admin and role = 'admin' and is_active is distinct from false
  ) then
    raise exception 'Vetëm administratori aktiv mund ta kryejë reset-in.';
  end if;

  perform id from public.work_reports for update;

  select count(*) into v_report_count from public.work_reports;
  select count(*) into v_item_count from public.work_report_items;

  if v_report_count = 0 then
    return jsonb_build_object('ok', true, 'report_count', 0, 'item_count', 0, 'message', 'Nuk ka punime aktive për t’u pastruar.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'report', to_jsonb(r),
        'items', coalesce((
          select jsonb_agg(to_jsonb(i) order by i.created_at nulls last)
          from public.work_report_items i where i.report_id = r.id
        ), '[]'::jsonb)
      ) order by r.report_date, r.created_at
    ), '[]'::jsonb
  ) into v_data
  from public.work_reports r;

  insert into public.work_reports_archive
    (period_label, report_count, item_count, archived_by, archive_data)
  values
    (v_period, v_report_count, v_item_count, v_admin, v_data);

  delete from public.work_report_items;
  delete from public.work_reports;

  return jsonb_build_object(
    'ok', true,
    'report_count', v_report_count,
    'item_count', v_item_count,
    'period_label', v_period
  );
end;
$$;

revoke all on function public.evo_reset_work_reports(text) from public, anon;
grant execute on function public.evo_reset_work_reports(text) to authenticated;

commit;
