-- Contract changes are defaults for future projects only.
-- Existing projects keep their assigned contract to protect their work and billing history.
create or replace function public.evo_set_default_contract(p_contract_id uuid,p_note text default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_old uuid;
begin
  if not public.is_admin() then
    raise exception 'Vetëm administratori mund të ndryshojë kontratën aktive.';
  end if;

  if not exists (
    select 1
    from public.evo_contracts
    where id=p_contract_id
      and status='active'
      and category='Punët ndërtimore dhe profesionale'
  ) then
    raise exception 'Kontrata e zgjedhur nuk është aktive ose nuk është e kategorisë së lejuar.';
  end if;

  select default_contract_id into v_old
  from public.evo_contract_settings
  where singleton=true
  for update;

  insert into public.evo_contract_settings(singleton,default_contract_id,updated_by,updated_at)
  values(true,p_contract_id,auth.uid(),now())
  on conflict(singleton) do update
    set default_contract_id=excluded.default_contract_id,
        updated_by=excluded.updated_by,
        updated_at=excluded.updated_at;

  if v_old is distinct from p_contract_id then
    insert into public.evo_contract_default_history(old_contract_id,new_contract_id,changed_by,note)
    values(v_old,p_contract_id,auth.uid(),nullif(trim(p_note),''));
  end if;

  return jsonb_build_object(
    'success',true,
    'default_contract_id',p_contract_id,
    'previous_default_contract_id',v_old,
    'applies_to','new_projects_only'
  );
end;
$function$;

revoke all on function public.evo_set_default_contract(uuid,text) from public;
grant execute on function public.evo_set_default_contract(uuid,text) to authenticated;
