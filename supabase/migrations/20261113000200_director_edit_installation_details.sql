-- Additive support for correcting published installation details without replacing orders.
alter table public.evo_installations
  add column if not exists modem_code text;

alter table public.evo_installations
  drop constraint if exists evo_installations_modem_code_length_check;
alter table public.evo_installations
  add constraint evo_installations_modem_code_length_check
  check (char_length(coalesce(modem_code,'')) <= 100);

alter table public.evo_installation_events
  add column if not exists details jsonb not null default '{}'::jsonb;

create or replace function public.evo_admin_edit_installation(
  p_installation_id uuid,
  p_admin_id uuid,
  p_changes jsonb
) returns public.evo_installations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_old public.evo_installations;
  v_new public.evo_installations;
  v_details jsonb := '{}'::jsonb;
begin
  select role into v_role
  from public.profiles
  where id = p_admin_id and is_active = true;
  if v_role is distinct from 'admin' then
    raise exception 'Vetëm drejtori mund t’i korrigjojë të dhënat e instalimit.';
  end if;

  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise exception 'Të dhënat e korrigjimit nuk janë të vlefshme.';
  end if;

  select * into v_old
  from public.evo_installations
  where id = p_installation_id
  for update;
  if not found then raise exception 'Instalimi nuk u gjet.'; end if;

  if char_length(btrim(coalesce(p_changes->>'customer_name', v_old.customer_name))) < 2
     or char_length(coalesce(p_changes->>'customer_name', v_old.customer_name)) > 200
     or char_length(coalesce(p_changes->>'address', v_old.address)) > 500
     or char_length(coalesce(p_changes->>'area', v_old.area)) > 200
     or char_length(coalesce(p_changes->>'phone', v_old.phone)) > 60
     or char_length(coalesce(p_changes->>'modem_code', '')) > 100
     or char_length(coalesce(p_changes->>'ott_username', '')) > 200
     or char_length(coalesce(p_changes->>'ott_code', '')) > 200 then
    raise exception 'Njëra nga fushat e korrigjuara tejkalon gjatësinë e lejuar.';
  end if;

  if coalesce(p_changes->>'customer_name',v_old.customer_name) is distinct from v_old.customer_name then
    v_details := v_details || jsonb_build_object('customer_name',jsonb_build_object('old',v_old.customer_name,'new',p_changes->>'customer_name'));
  end if;
  if coalesce(p_changes->>'address',v_old.address) is distinct from v_old.address then
    v_details := v_details || jsonb_build_object('address',jsonb_build_object('old',v_old.address,'new',p_changes->>'address'));
  end if;
  if coalesce(p_changes->>'area',v_old.area) is distinct from v_old.area then
    v_details := v_details || jsonb_build_object('area',jsonb_build_object('old',v_old.area,'new',p_changes->>'area'));
  end if;
  if coalesce(p_changes->>'phone',v_old.phone) is distinct from v_old.phone then
    v_details := v_details || jsonb_build_object('phone',jsonb_build_object('old',v_old.phone,'new',p_changes->>'phone'));
  end if;
  if nullif(p_changes->>'modem_code','') is distinct from v_old.modem_code then
    v_details := v_details || jsonb_build_object('modem_code',jsonb_build_object('old',v_old.modem_code,'new',nullif(p_changes->>'modem_code','')));
  end if;
  if nullif(p_changes->>'ott_username','') is distinct from v_old.ott_username then
    v_details := v_details || jsonb_build_object('ott_username',jsonb_build_object('old',v_old.ott_username,'new',nullif(p_changes->>'ott_username','')));
  end if;
  if nullif(p_changes->>'ott_code','') is distinct from v_old.ott_code then
    v_details := v_details || jsonb_build_object('ott_code',jsonb_build_object('old',v_old.ott_code,'new',nullif(p_changes->>'ott_code','')));
  end if;

  if v_details <> '{}'::jsonb then
    update public.evo_installations
    set customer_name=coalesce(p_changes->>'customer_name',customer_name),
        address=coalesce(p_changes->>'address',address),
        area=coalesce(p_changes->>'area',area),
        phone=coalesce(p_changes->>'phone',phone),
        modem_code=nullif(p_changes->>'modem_code',''),
        ott_username=nullif(p_changes->>'ott_username',''),
        ott_code=nullif(p_changes->>'ott_code',''),
        updated_at=now()
    where id=p_installation_id
    returning * into v_new;

    insert into public.evo_installation_events
      (installation_id,actor_id,event_type,old_status,new_status,comment,details)
    values
      (p_installation_id,p_admin_id,'details_edited',v_old.status,v_old.status,
       'Drejtori korrigjoi të dhënat e klientit.',v_details);
  else
    v_new := v_old;
  end if;

  return v_new;
end;
$$;

revoke all on function public.evo_admin_edit_installation(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.evo_admin_edit_installation(uuid,uuid,jsonb) to service_role;
