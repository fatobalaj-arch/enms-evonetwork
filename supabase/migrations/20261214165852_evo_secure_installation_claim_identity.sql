create or replace function public.evo_claim_installation(p_installation_id uuid, p_worker_id uuid)
returns public.evo_installations
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_row public.evo_installations;
begin
  if auth.uid() is null or p_worker_id is distinct from auth.uid() then
    raise exception 'Nuk keni autorizim për ta marrë këtë porosi përsipër.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active is true and p.role = 'worker'
  ) then
    raise exception 'Vetëm punëtori aktiv mund ta marrë porosinë përsipër.' using errcode = '42501';
  end if;
  update public.evo_installations
     set status = 'claimed', claimed_by = auth.uid(), claimed_at = now(), updated_at = now()
   where id = p_installation_id
     and deleted_at is null
     and status = 'available'
     and claimed_by is null
     and published_at is not null
  returning * into v_row;
  if not found then
    raise exception 'Porosia nuk është më e lirë ose është hequr nga lista. Rifresko listën.';
  end if;
  insert into public.evo_installation_events(installation_id, actor_id, event_type, old_status, new_status)
  values (p_installation_id, auth.uid(), 'claimed', 'available', 'claimed');
  return v_row;
end;
$function$;
revoke all on function public.evo_claim_installation(uuid, uuid) from public, anon;
grant execute on function public.evo_claim_installation(uuid, uuid) to authenticated;