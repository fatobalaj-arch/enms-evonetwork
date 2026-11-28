-- Atomic safety checks for the destructive installation-cycle reset.
-- Apply only after migration-history reconciliation and disposable-project validation.
-- The service-role API must pass p_export_ack=true after the admin saves the final archive.

drop function if exists public.evo_reset_installations_cycle(uuid, text);

create function public.evo_reset_installations_cycle(
  p_admin_id uuid,
  p_confirmation text,
  p_export_ack boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_events bigint := 0;
  v_entries bigint := 0;
  v_installations bigint := 0;
  v_batches bigint := 0;
  v_completed bigint := 0;
  v_active bigint := 0;
begin
  if p_confirmation is distinct from 'RESET INSTALIMET TELEKOM' then
    raise exception 'Konfirmimi i reset-it nuk është i saktë.';
  end if;

  if p_export_ack is distinct from true then
    raise exception 'Konfirmo ruajtjen e eksportit final para reset-it.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = p_admin_id
      and p.role = 'admin'
      and coalesce(p.is_active, true) = true
  ) then
    raise exception 'Vetëm drejtori me llogari aktive mund të bëjë reset.';
  end if;

  -- Fixed lock order serializes reset with batch publish/import and row
  -- claim/status/entry/event writes. Locks are held until transaction end.
  lock table
    public.evo_installation_batches,
    public.evo_installations,
    public.evo_installation_entries,
    public.evo_installation_events
  in exclusive mode;

  select count(*) into v_completed
  from public.evo_installations
  where status = 'completed';

  if v_completed < 140 then
    raise exception 'Reset-i lejohet vetëm pas 140 instalimeve të përfunduara. Aktualisht: %/140.', v_completed;
  end if;

  select count(*) into v_active
  from public.evo_installations
  where status in ('claimed', 'in_progress');

  if v_active > 0 then
    raise exception 'Reset-i ndalohet derisa të zgjidhen % instalime të marra ose në proces.', v_active;
  end if;

  delete from public.evo_installation_events
   where installation_id in (select id from public.evo_installations);
  get diagnostics v_events = row_count;

  delete from public.evo_installation_entries
   where installation_id in (select id from public.evo_installations);
  get diagnostics v_entries = row_count;

  delete from public.evo_installations;
  get diagnostics v_installations = row_count;

  delete from public.evo_installation_batches;
  get diagnostics v_batches = row_count;

  return jsonb_build_object(
    'deleted_events', v_events,
    'deleted_entries', v_entries,
    'deleted_installations', v_installations,
    'deleted_batches', v_batches,
    'completed_before_reset', v_completed,
    'export_acknowledged', true
  );
end;
$$;

revoke all on function public.evo_reset_installations_cycle(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.evo_reset_installations_cycle(uuid, text, boolean) to service_role;
