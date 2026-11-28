begin;
alter table public.evo_installations
  add column if not exists lc text,
  add column if not exists username text;

alter table public.evo_installations
  add constraint evo_installations_extra_fields_length_check
  check (
    char_length(coalesce(external_order_no,'')) <= 120 and
    char_length(coalesce(service_type,'')) <= 120 and
    char_length(coalesce(lc,'')) <= 200 and
    char_length(coalesce(username,'')) <= 200
  ) not valid;

alter table public.evo_installations
  validate constraint evo_installations_extra_fields_length_check;

create or replace function public.evo_admin_edit_installation(
  p_installation_id uuid,
  p_admin_id uuid,
  p_customer_name text,
  p_area text,
  p_address text,
  p_phone text,
  p_modem_code text,
  p_ott_username text,
  p_ott_code text,
  p_identity_key text,
  p_external_order_no text,
  p_service_type text,
  p_lc text,
  p_username text
)
returns public.evo_installations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.evo_installations%rowtype;
  v_new public.evo_installations%rowtype;
  v_role text;
  v_changed text[];
begin
  select role into v_role from public.profiles
  where id = p_admin_id and is_active = true;
  if v_role is distinct from 'admin' then
    raise exception 'Vetëm drejtori aktiv mund të ndryshojë instalimin.';
  end if;
  if length(btrim(coalesce(p_customer_name,''))) < 2 then
    raise exception 'Emri i klientit duhet të ketë së paku 2 karaktere.';
  end if;
  if length(coalesce(p_identity_key,'')) <> 64 then
    raise exception 'Identifikuesi i instalimit nuk është i vlefshëm.';
  end if;
  if exists (
    select 1 from public.evo_installations
    where identity_key = p_identity_key and id <> p_installation_id
  ) then
    raise exception 'Këto të dhëna identifikojnë një instalim tjetër ekzistues. Kontrollo kodin e modemit dhe OTT.';
  end if;
  select * into v_old from public.evo_installations
  where id = p_installation_id for update;
  if not found then raise exception 'Instalimi nuk u gjet.'; end if;

  v_changed := array_remove(array[
    case when coalesce(v_old.customer_name,'') <> coalesce(p_customer_name,'') then 'customer_name' end,
    case when coalesce(v_old.area,'') <> coalesce(p_area,'') then 'area' end,
    case when coalesce(v_old.address,'') <> coalesce(p_address,'') then 'address' end,
    case when coalesce(v_old.phone,'') <> coalesce(p_phone,'') then 'phone' end,
    case when coalesce(v_old.modem_code,'') <> coalesce(p_modem_code,'') then 'modem_code' end,
    case when coalesce(v_old.ott_username,'') <> coalesce(p_ott_username,'') then 'ott_username' end,
    case when coalesce(v_old.ott_code,'') <> coalesce(p_ott_code,'') then 'ott_code' end,
    case when coalesce(v_old.external_order_no,'') <> coalesce(p_external_order_no,'') then 'external_order_no' end,
    case when coalesce(v_old.service_type,'') <> coalesce(p_service_type,'') then 'service_type' end,
    case when coalesce(v_old.lc,'') <> coalesce(p_lc,'') then 'lc' end,
    case when coalesce(v_old.username,'') <> coalesce(p_username,'') then 'username' end
  ], null);

  update public.evo_installations
  set customer_name = btrim(p_customer_name),
      area = coalesce(p_area,''),
      address = coalesce(p_address,''),
      phone = coalesce(p_phone,''),
      modem_code = nullif(btrim(coalesce(p_modem_code,'')),''),
      ott_username = nullif(btrim(coalesce(p_ott_username,'')),''),
      ott_code = nullif(btrim(coalesce(p_ott_code,'')),''),
      external_order_no = nullif(btrim(coalesce(p_external_order_no,'')),''),
      service_type = coalesce(nullif(btrim(coalesce(p_service_type,'')),''),'Internet + TV'),
      lc = nullif(btrim(coalesce(p_lc,'')),''),
      username = nullif(btrim(coalesce(p_username,'')),''),
      identity_key = p_identity_key,
      updated_at = now()
  where id = p_installation_id
  returning * into v_new;

  insert into public.evo_installation_events
    (installation_id, actor_id, event_type, old_status, new_status, comment)
  values
    (p_installation_id, p_admin_id, 'edited', v_old.status, v_new.status,
     case when cardinality(v_changed)=0 then 'U ruajt pa ndryshime në fusha.'
          else 'U korrigjuan fushat: ' || array_to_string(v_changed, ', ') end);
  return v_new;
end;
$$;

revoke all on function public.evo_admin_edit_installation(uuid,uuid,text,text,text,text,text,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.evo_admin_edit_installation(uuid,uuid,text,text,text,text,text,text,text,text,text,text,text,text) to service_role;
commit;