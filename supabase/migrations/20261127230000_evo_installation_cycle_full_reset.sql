-- Permanently clear the current EVO installation cycle after the director has exported the A4 report.
-- The API authenticates the admin and invokes this function with the service-role client.
create or replace function public.evo_reset_installations_cycle(
  p_admin_id uuid,
  p_confirmation text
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
begin
  if p_confirmation is distinct from 'RESET INSTALIMET TELEKOM' then
    raise exception 'Konfirmimi i reset-it nuk është i saktë.';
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

  -- Delete all cycle-owned records in FK-safe order, atomically.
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
    'deleted_batches', v_batches
  );
end;
$$;

revoke all on function public.evo_reset_installations_cycle(uuid, text) from public, anon, authenticated;
grant execute on function public.evo_reset_installations_cycle(uuid, text) to service_role;
