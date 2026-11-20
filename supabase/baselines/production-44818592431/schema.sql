


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "private"."ensure_evo_project_finance"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
DECLARE
  v_created_by uuid;
BEGIN
  v_created_by := (SELECT auth.uid());
  IF v_created_by IS NULL THEN
    SELECT p.id INTO v_created_by
    FROM public.profiles p
    WHERE p.role = 'admin' AND p.is_active = true
    ORDER BY p.created_at ASC
    LIMIT 1;
  END IF;

  IF v_created_by IS NULL THEN
    RAISE EXCEPTION 'Cannot create project finance record: no active administrator found';
  END IF;

  INSERT INTO public.evo_project_finance (project_id, created_by)
  VALUES (NEW.id, v_created_by)
  ON CONFLICT (project_id) DO NOTHING;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "private"."ensure_evo_project_finance"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."work_report_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "position_id" "uuid" NOT NULL,
    "quantity" numeric(12,2) NOT NULL,
    "unit" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "unit_price" numeric,
    "contract_item_id" "uuid",
    CONSTRAINT "work_report_items_quantity_check" CHECK (("quantity" > (0)::numeric))
);


ALTER TABLE "public"."work_report_items" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."evo_admin_list_work_report_items"() RETURNS SETOF "public"."work_report_items"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not private.is_admin() then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select wi.*
    from public.work_report_items as wi
    order by wi.created_at desc, wi.id asc;
end;
$$;


ALTER FUNCTION "private"."evo_admin_list_work_report_items"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active is true
  );
$$;


ALTER FUNCTION "private"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."block_gpon_expansion_from_regular_work"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if exists (
    select 1
    from public.projects p
    where p.id = new.project_id
      and lower(p.name) = lower('Rahovica – Zgjerimi GPON')
  ) then
    raise exception 'Ky projekt është evidencë e zgjerimit GPON; raportet e zakonshme të punës nuk lejohen.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."block_gpon_expansion_from_regular_work"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_evo_priority_task"("p_task_id" "uuid", "p_worker_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
 v_task public.evo_priority_tasks%rowtype;
 v_update public.evo_priority_task_updates%rowtype;
begin
 if p_task_id is null or p_worker_id is null then
  raise exception 'Intervenimi ose punëtori nuk është i vlefshëm.';
 end if;

 if not exists(
  select 1 from public.profiles
  where id=p_worker_id and role='worker' and is_active is distinct from false
 ) then
  raise exception 'Llogaria e punëtorit nuk është aktive.';
 end if;

 update public.evo_priority_tasks
 set claimed_by=p_worker_id,claimed_at=now(),updated_at=now()
 where id=p_task_id and is_active=true and claimed_by is null
 returning * into v_task;

 if not found then
  select * into v_task from public.evo_priority_tasks where id=p_task_id;
  if not found or v_task.is_active=false then
   return jsonb_build_object('ok',false,'reason','not_available');
  end if;
  if v_task.claimed_by=p_worker_id then
   select * into v_update from public.evo_priority_task_updates
   where task_id=p_task_id and worker_id=p_worker_id;
   return jsonb_build_object('ok',true,'already_claimed',true,'task_id',p_task_id,'status',coalesce(v_update.status,'accepted'));
  end if;
  return jsonb_build_object('ok',false,'reason','already_claimed','claimed_by',v_task.claimed_by);
 end if;

 insert into public.evo_priority_task_updates(task_id,worker_id,status,accepted_at,updated_at)
 values(p_task_id,p_worker_id,'accepted',now(),now())
 on conflict(task_id,worker_id) do update
 set status=case when public.evo_priority_task_updates.status='new'
                 then 'accepted' else public.evo_priority_task_updates.status end,
     accepted_at=coalesce(public.evo_priority_task_updates.accepted_at,now()),
     updated_at=now()
 where public.evo_priority_task_updates.status in ('new','accepted','in_progress')
 returning * into v_update;

 if not found then
  raise exception 'Caktimi i mëparshëm i punëtorit nuk lejon marrjen e kësaj detyre.';
 end if;

 return jsonb_build_object('ok',true,'task_id',p_task_id,'claimed_by',p_worker_id,
  'claimed_at',v_task.claimed_at,'status',v_update.status);
end;
$$;


ALTER FUNCTION "public"."claim_evo_priority_task"("p_task_id" "uuid", "p_worker_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_installations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "batch_id" "uuid" NOT NULL,
    "external_order_no" "text",
    "customer_name" "text" NOT NULL,
    "address" "text" DEFAULT ''::"text" NOT NULL,
    "area" "text" DEFAULT ''::"text" NOT NULL,
    "phone" "text" DEFAULT ''::"text" NOT NULL,
    "service_type" "text" DEFAULT 'Internet + TV'::"text" NOT NULL,
    "ott_username" "text",
    "ott_code" "text",
    "status" "text" DEFAULT 'available'::"text" NOT NULL,
    "claimed_by" "uuid",
    "claimed_at" timestamp with time zone,
    "comment" "text" DEFAULT ''::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "identity_key" "text" NOT NULL,
    "modem_code" "text",
    "lc" "text",
    "username" "text",
    CONSTRAINT "evo_installations_check" CHECK ((("char_length"("address") <= 500) AND ("char_length"("area") <= 200) AND ("char_length"("phone") <= 60))),
    CONSTRAINT "evo_installations_check1" CHECK ((("char_length"(COALESCE("ott_username", ''::"text")) <= 200) AND ("char_length"(COALESCE("ott_code", ''::"text")) <= 200))),
    CONSTRAINT "evo_installations_comment_check" CHECK (("char_length"("comment") <= 4000)),
    CONSTRAINT "evo_installations_customer_name_check" CHECK ((("char_length"("btrim"("customer_name")) >= 2) AND ("char_length"("btrim"("customer_name")) <= 200))),
    CONSTRAINT "evo_installations_extra_fields_length_check" CHECK ((("char_length"(COALESCE("external_order_no", ''::"text")) <= 120) AND ("char_length"(COALESCE("service_type", ''::"text")) <= 120) AND ("char_length"(COALESCE("lc", ''::"text")) <= 200) AND ("char_length"(COALESCE("username", ''::"text")) <= 200))),
    CONSTRAINT "evo_installations_status_check" CHECK (("status" = ANY (ARRAY['available'::"text", 'claimed'::"text", 'in_progress'::"text", 'completed'::"text", 'not_possible'::"text"])))
);


ALTER TABLE "public"."evo_installations" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_admin_edit_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_customer_name" "text", "p_area" "text", "p_address" "text", "p_phone" "text", "p_modem_code" "text", "p_ott_username" "text", "p_ott_code" "text", "p_identity_key" "text", "p_external_order_no" "text", "p_service_type" "text", "p_lc" "text", "p_username" "text") RETURNS "public"."evo_installations"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."evo_admin_edit_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_customer_name" "text", "p_area" "text", "p_address" "text", "p_phone" "text", "p_modem_code" "text", "p_ott_username" "text", "p_ott_code" "text", "p_identity_key" "text", "p_external_order_no" "text", "p_service_type" "text", "p_lc" "text", "p_username" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_apply_default_contract_to_project"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if new.contract_id is null then
    select default_contract_id into new.contract_id
    from public.evo_contract_settings where singleton=true;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_apply_default_contract_to_project"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_apply_material_movement"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_stock numeric(14,3);
  v_unit text;
  v_active boolean;
  v_price numeric(14,4);
begin
  if not private.is_admin() then
    raise exception 'Vetëm administratori mund të regjistrojë lëvizje të materialeve.';
  end if;
  select current_stock, unit, is_active, unit_price
    into v_stock, v_unit, v_active, v_price
    from public.evo_materials
    where id = new.material_id
    for update;
  if not found then raise exception 'Materiali nuk u gjet.'; end if;
  if not v_active then raise exception 'Materiali është joaktiv.'; end if;
  if lower(btrim(v_unit)) <> lower(btrim(new.unit)) then
    raise exception 'Njësia nuk përputhet me katalogun e materialeve.';
  end if;
  if new.unit_price is null or new.unit_price = 0 then new.unit_price := v_price; end if;
  if new.movement_type = 'out' and v_stock < new.quantity then
    raise exception 'Stoku nuk mjafton. Gjendja aktuale: % %.', v_stock, v_unit;
  end if;
  if new.movement_type in ('in','return') then
    update public.evo_materials
      set current_stock = current_stock + new.quantity, updated_at = now()
      where id = new.material_id;
  else
    update public.evo_materials
      set current_stock = current_stock - new.quantity, updated_at = now()
      where id = new.material_id;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_apply_material_movement"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_autolink_gpon_line_exact"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
 v_project uuid; v_contract uuid; v_pos uuid; v_item uuid; v_count integer;
 v_name text; v_unit text; v_target_code text;
begin
 select project_id into v_project from public.evo_gpon_reports where id=new.report_id;
 if v_project is null then raise exception 'Raporti GPON nuk u gjet.'; end if;
 select contract_id into v_contract from public.projects where id=v_project;
 if v_contract is null then return new; end if;
 v_name:=lower(regexp_replace(trim(coalesce(new.position_name,'')),'[[:space:]]+',' ','g'));
 v_unit:=lower(trim(coalesce(new.unit,'')));
 if new.position_id is null then
  select count(*),(array_agg(pp.id))[1] into v_count,v_pos
  from public.project_positions pp
  where pp.project_id=v_project and lower(trim(pp.name))=lower(trim(new.position_name))
    and lower(trim(pp.unit))=v_unit;
  if v_count=1 then new.position_id:=v_pos; end if;
 end if;

 if new.contract_item_id is null and v_unit in ('m','metër','metra','meter','metre')
 and (v_name ~ '^(flet|flat)[[:space:]]*(2|4|8|12)[[:space:]]*(f|fije)$'
   or v_name ~ '^adss[[:space:]]*(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)$')
 and (coalesce(new.category,'') ilike '%kabllo%' or coalesce(new.category,'') ilike '%flet%' or v_name like 'adss%') then
  v_target_code:='32.0';
 elsif new.contract_item_id is null and v_unit in ('copë','copa','cope')
   and (v_name='fdb' or v_name like 'xhunt %' or v_name like 'xhunt%') then
  v_target_code:='40.0';
 elsif new.contract_item_id is null and v_unit in ('copë','copa','cope')
   and v_name like 'splitter primar%' then
  v_target_code:='36.0';
 elsif new.contract_item_id is null and v_unit in ('m','metër','metra','meter','metre')
   and (v_name like 'kabllo indoor %' or v_name like 'kabllo e brendshme %') then
  v_target_code:='31.1';
 end if;

 if new.contract_item_id is null and v_target_code is not null then
  select count(*),(array_agg(ci.id))[1] into v_count,v_item
  from public.evo_contract_items ci
  where ci.contract_id=v_contract and ci.item_code=v_target_code
   and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër'
     when 'meter' then 'metër' when 'metre' then 'metër'
     when 'copë' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
   =(case v_unit when 'm' then 'metër' when 'metra' then 'metër'
     when 'meter' then 'metër' when 'metre' then 'metër'
     when 'copa' then 'copë' when 'cope' then 'copë' else v_unit end);
  if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;

 if new.contract_item_id is null then
  select count(*),(array_agg(ci.id))[1] into v_count,v_item
  from public.evo_contract_items ci
  where ci.contract_id=v_contract and lower(trim(ci.description))=lower(trim(new.position_name))
  and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër'
    when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë'
    else lower(trim(ci.unit)) end)
   =(case v_unit when 'm' then 'metër' when 'metra' then 'metër'
    when 'meter' then 'metër' when 'copë' then 'copë' when 'copa' then 'copë'
    else v_unit end);
  if v_count=1 then new.contract_item_id:=v_item; end if;
 end if;
 return new;
end;
$_$;


ALTER FUNCTION "public"."evo_autolink_gpon_line_exact"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_block_archive_for_active_projects"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $_$
declare
  v_project_id uuid;
  v_project_name text;
begin
  if jsonb_typeof(new.archive_data) = 'array' then
    for v_project_id in
      select distinct (entry->'report'->>'project_id')::uuid
      from jsonb_array_elements(new.archive_data) as entry
      where coalesce(entry->'report'->>'project_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    loop
      select p.name into v_project_name
      from public.projects p
      where p.id = v_project_id and lower(trim(p.status)) = 'active'
      limit 1;
      if v_project_name is not null then
        raise exception 'Arkivimi u ndalua: projekti "%" është ende aktiv. Mbylle projektin para arkivimit.', v_project_name;
      end if;
      v_project_name := null;
    end loop;
  end if;
  return new;
end;
$_$;


ALTER FUNCTION "public"."evo_block_archive_for_active_projects"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_capture_change_audit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_id text;
  v_request_id text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_id := coalesce(v_new->>'id', v_new->>'report_id', v_new->>'project_id', 'unknown');
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_id := coalesce(v_new->>'id', v_new->>'report_id', v_new->>'project_id', 'unknown');
    IF v_old = v_new THEN RETURN NEW; END IF;
  ELSE
    v_old := to_jsonb(OLD);
    v_id := coalesce(v_old->>'id', v_old->>'report_id', v_old->>'project_id', 'unknown');
  END IF;

  v_request_id := nullif(current_setting('request.jwt.claim.jti', true), '');

  INSERT INTO public.evo_change_audit
    (table_name,record_id,operation,actor_id,request_id,old_data,new_data)
  VALUES
    (TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME,v_id,TG_OP,auth.uid(),
     v_request_id,v_old,v_new);

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."evo_capture_change_audit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_claim_installation"("p_installation_id" "uuid", "p_worker_id" "uuid") RETURNS "public"."evo_installations"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare v_row public.evo_installations;
begin
  update public.evo_installations
     set status = 'claimed', claimed_by = p_worker_id, claimed_at = now(), updated_at = now()
   where id = p_installation_id
     and status = 'available'
     and claimed_by is null
     and published_at is not null
  returning * into v_row;
  if not found then
    raise exception 'Porosia nuk është më e lirë. Rifresko listën.';
  end if;
  insert into public.evo_installation_events(installation_id, actor_id, event_type, old_status, new_status)
  values (p_installation_id, p_worker_id, 'claimed', 'available', 'claimed');
  return v_row;
end;
$$;


ALTER FUNCTION "public"."evo_claim_installation"("p_installation_id" "uuid", "p_worker_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_close_priority_intervention_without_expenses"("p_task_id" "uuid", "p_worker_id" "uuid", "p_comment" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_now timestamptz := now();
begin
  if p_task_id is null or p_worker_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000 then
    raise exception 'Shkruaj komentin e punës (3 deri në 3000 karaktere).';
  end if;
  if not exists (
    select 1 from public.profiles
    where id=p_worker_id and role='worker' and is_active is distinct from false
  ) then raise exception 'Llogaria e punëtorit nuk është aktive.'; end if;

  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Vetëm punëtori përgjegjës mund ta mbyllë intervenimin.';
  end if;
  if not v_task.is_active then
    return jsonb_build_object('ok',true,'closed',true,'already_closed',true,
      'task_title',v_task.title,'location',v_task.location);
  end if;

  update public.evo_priority_tasks
  set is_active=false,closed_at=coalesce(closed_at,v_now),
      closed_by=coalesce(closed_by,p_worker_id),
      resolution_note=left(trim(p_comment),3000),updated_at=v_now
  where id=p_task_id and is_active=true;

  insert into public.evo_priority_task_updates
    (task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values (p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict (task_id,worker_id) do update
    set status='completed',completion_comment=excluded.completion_comment,
        completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
        updated_at=excluded.updated_at;

  return jsonb_build_object('ok',true,'closed',true,'expense_report_created',false,
    'task_title',v_task.title,'location',v_task.location);
end;
$$;


ALTER FUNCTION "public"."evo_close_priority_intervention_without_expenses"("p_task_id" "uuid", "p_worker_id" "uuid", "p_comment" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_complete_intervention_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_project_id" "uuid", "p_comment" "text", "p_items" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_finance_id uuid;
  v_total numeric(14,2);
  v_item_count integer;
  v_now timestamptz := now();
  v_date date;
begin
  if p_worker_id is null or p_task_id is null or p_project_id is null
     or length(trim(coalesce(p_comment,''))) < 3
     or length(coalesce(p_comment,'')) > 3000
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 100 then
    raise exception 'Të dhënat e raportit nuk janë të vlefshme.';
  end if;
  if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.project_id is distinct from p_project_id then
    raise exception 'Projekti i raportit nuk përputhet me projektin e intervenimit.';
  end if;
  if v_task.claimed_by is distinct from p_worker_id then
    raise exception 'Intervenimi i është caktuar një punëtori tjetër.';
  end if;
  select * into v_project from public.projects where id=p_project_id and status='active';
  if not found or v_project.contract_id is null then
    raise exception 'Projekti nuk është aktiv ose nuk ka kontratë të lidhur.';
  end if;

  select id into v_report_id from public.work_reports where source_intervention_task_id=p_task_id limit 1;
  if v_report_id is not null then
    select id into v_finance_id from public.evo_intervention_finance where priority_task_id=p_task_id;
    if v_finance_id is null then
      select coalesce(calculated_total,0) into v_total from public.work_reports where id=v_report_id;
      insert into public.evo_intervention_finance(priority_task_id,worker_id,closed_at,total_amount)
      values(p_task_id,p_worker_id,v_now,coalesce(v_total,0)) returning id into v_finance_id;
      insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
      select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
      from public.work_report_items wri
      where wri.report_id=v_report_id and wri.unit_price is not null
      group by wri.position_id;
    end if;
    update public.evo_priority_tasks set is_active=false,closed_at=coalesce(closed_at,v_now),
      closed_by=coalesce(closed_by,p_worker_id),resolution_note=left(trim(p_comment),3000),updated_at=v_now
      where id=p_task_id;
    insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
    values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
    on conflict(task_id,worker_id) do update set status='completed',
      completion_comment=excluded.completion_comment,
      completed_at=coalesce(public.evo_priority_task_updates.completed_at,excluded.completed_at),
      updated_at=excluded.updated_at;
    select coalesce(calculated_total,0) into v_total from public.work_reports where id=v_report_id;
    return jsonb_build_object('ok',true,'closed',true,'duplicate_prevented',true,'report_id',v_report_id,
      'calculated_total',coalesce(v_total,0),'task_title',v_task.title,'location',v_task.location);
  end if;
  if not v_task.is_active then raise exception 'Ky intervenim është mbyllur tashmë.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
      or length(coalesce(x.unit,''))>40 or length(coalesce(x.description,''))>1000
  ) then raise exception 'Pozicionet ose sasitë nuk janë të vlefshme.'; end if;
  select count(*) into v_item_count from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
  if v_item_count<>jsonb_array_length(p_items) then raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    left join public.work_positions wp on wp.id=x.position_id and (wp.is_active is distinct from false or (lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa')))
    where wp.id is null
  ) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    where nullif(trim(coalesce(x.unit,'')),'') is not null
      and (case lower(trim(x.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(x.unit)) end)
      <> (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
  ) then raise exception 'Njësia e raportuar nuk përputhet me katalogun e pozicioneve.'; end if;

  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    join public.work_positions wp on wp.id=x.position_id
    join lateral (
      select count(*) n from public.evo_catalog_contract_mappings m
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
        and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
        = (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
    ) mcount on true
    where (wp.source_catalog_id is null or coalesce(mcount.n,0)<>1)
      and not (wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa'))
  ) then raise exception 'Pozicioni ka më shumë se një lidhje kontraktuale; kërkohet verifikim.'; end if;

  select round(coalesce(sum(x.quantity*coalesce(matched.unit_price,case when wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa') then 2.10::numeric end)),0),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  left join lateral (
    select ci.unit_price
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and (case lower(trim(ci.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(ci.unit)) end)
      = (case lower(trim(wp.unit)) when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë' else lower(trim(wp.unit)) end)
    limit 1
  ) matched on true;

  v_date:=coalesce((v_now at time zone 'Europe/Belgrade')::date,v_task.due_date);
  insert into public.work_reports(worker_id,project_id,report_date,description,status,source_intervention_task_id,calculated_total)
  values(p_worker_id,p_project_id,v_date,'Intervenimi: '||v_task.title||' · '||coalesce(v_task.location,'')||E'\n'||trim(p_comment),
    'pending',p_task_id,v_total) returning id into v_report_id;

  insert into public.work_report_items(report_id,position_id,quantity,unit,description,unit_price)
  select v_report_id,x.position_id,x.quantity,coalesce(nullif(trim(x.unit),''),wp.unit),
    left(coalesce(x.description,''),1000),
    coalesce((select ci.unit_price from public.evo_catalog_contract_mappings m join public.evo_contract_items ci on ci.id=m.contract_item_id where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id limit 1),case when wp.source_catalog_id is null and lower(btrim(wp.name))='fdb' and lower(trim(wp.unit)) in ('copë','cope','cop','copa') and lower(trim(x.unit)) in ('copë','cope','cop','copa') then 2.10::numeric end)
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id;

  insert into public.evo_intervention_finance(priority_task_id,worker_id,closed_at,total_amount)
  values(p_task_id,p_worker_id,v_now,v_total) returning id into v_finance_id;
  insert into public.evo_intervention_finance_items(intervention_finance_id,position_id,quantity,unit,unit_price)
  select v_finance_id,wri.position_id,sum(wri.quantity),min(wri.unit),min(wri.unit_price)
  from public.work_report_items wri
  where wri.report_id=v_report_id and wri.unit_price is not null
  group by wri.position_id;

  update public.evo_priority_tasks set is_active=false,closed_at=v_now,closed_by=p_worker_id,
    resolution_note=left(trim(p_comment),3000),updated_at=v_now
    where id=p_task_id and is_active=true;
  if not found then raise exception 'Intervenimi ndryshoi gjatë ruajtjes; raporti u anulua.'; end if;
  insert into public.evo_priority_task_updates(task_id,worker_id,status,completion_comment,completed_at,updated_at)
  values(p_task_id,p_worker_id,'completed',left(trim(p_comment),3000),v_now,v_now)
  on conflict(task_id,worker_id) do update set status='completed',completion_comment=excluded.completion_comment,
    completed_at=excluded.completed_at,updated_at=excluded.updated_at;

  return jsonb_build_object('ok',true,'closed',true,'report_id',v_report_id,'calculated_total',v_total,
    'duplicate_prevented',false,'task_title',v_task.title,'location',v_task.location);
end;
$$;


ALTER FUNCTION "public"."evo_complete_intervention_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_project_id" "uuid", "p_comment" "text", "p_items" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_finalize_gpon_report_approval"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if new.status = 'approved'
     and old.status is distinct from new.status
     and coalesce((select private.is_admin()), false) then
    update public.evo_gpon_report_items i
       set approved_quantity = coalesce(i.approved_quantity, i.quantity),
           approved_unit_price = coalesce(i.approved_unit_price, i.unit_price)
     where i.report_id = new.id;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_finalize_gpon_report_approval"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_guard_project_work_entry_financials"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  actor_role text;
begin
  if auth.uid() is null then
    return new;
  end if;
  select p.role into actor_role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true;

  if actor_role is distinct from 'admin' then
    if new.approved_unit_price_snapshot is not null
       or new.approved_total_snapshot is not null then
      raise exception 'Punëtori nuk mund të caktojë çmime ose vlera financiare.'
        using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (
      new.approved_unit_price_snapshot is distinct from old.approved_unit_price_snapshot
      or new.approved_total_snapshot is distinct from old.approved_total_snapshot
    ) then
      raise exception 'Vetëm administratori mund të ndryshojë vlerat financiare.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_guard_project_work_entry_financials"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_guard_work_report_contract_mapping"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_invalid integer := 0;
begin
  if new.status='approved' and old.status is distinct from new.status then
    select wr.project_id into v_project_id
    from public.work_reports wr
    where wr.id=new.id;

    select p.contract_id into v_contract_id
    from public.projects p
    where p.id=v_project_id;

    if v_contract_id is null then
      raise exception 'Projekti nuk ka kontratë të lidhur; raporti nuk mund të aprovohet.';
    end if;

    select count(*) into v_invalid
    from public.work_report_items i
    left join public.work_positions wp on wp.id=i.position_id
    left join lateral (
      select
        count(*) as matches,
        (array_agg(ci.id))[1] as contract_item_id,
        min(ci.unit_price) as unit_price
      from public.evo_catalog_contract_mappings m
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where m.catalog_item_id=wp.source_catalog_id
        and m.contract_id=v_contract_id
        and (case lower(trim(coalesce(ci.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(ci.unit,''))) end)
        = (case lower(trim(coalesce(wp.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(wp.unit,''))) end)
        and (case lower(trim(coalesce(ci.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(ci.unit,''))) end)
        = (case lower(trim(coalesce(i.unit,'')))
          when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
          when 'cop' then 'copë' when 'cope' then 'copë' when 'copa' then 'copë'
          else lower(trim(coalesce(i.unit,''))) end)
    ) matched on true
    where i.report_id=new.id
      and (
        wp.id is null
        or wp.source_catalog_id is null
        or coalesce(matched.matches,0)<>1
        or i.contract_item_id is distinct from matched.contract_item_id
        or i.unit_price is distinct from matched.unit_price
      );

    if v_invalid>0 then
      raise exception 'Raporti ka % pozicione pa lidhje unike me kontratën ose me çmim kontraktual. Korrigjo katalogun para aprovimit.',v_invalid;
    end if;
  end if;

  return new;
end
$$;


ALTER FUNCTION "public"."evo_guard_work_report_contract_mapping"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_intervention_mutate"("p_action" "text", "p_ticket_id" "uuid" DEFAULT NULL::"uuid", "p_actor_id" "uuid" DEFAULT NULL::"uuid", "p_customer_name" "text" DEFAULT NULL::"text", "p_location" "text" DEFAULT NULL::"text", "p_reference" "text" DEFAULT NULL::"text", "p_phone" "text" DEFAULT NULL::"text", "p_problem" "text" DEFAULT NULL::"text", "p_work_done" "text" DEFAULT NULL::"text", "p_expenses" numeric DEFAULT NULL::numeric, "p_worker_name" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
 v_ticket public.evo_interventions%rowtype;
 v_now timestamptz := now();
 v_previous_work text;
 v_previous_expenses numeric;
begin
 if p_actor_id is null or not exists(select 1 from public.profiles where id=p_actor_id and is_active is distinct from false and role in ('admin','worker')) then
  raise exception 'Llogaria nuk është aktive.';
 end if;
 if p_action='create' then
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Vetëm administratori mund të hapë tiketë.'; end if;
  insert into public.evo_interventions(customer_name,location,reference,phone,problem,created_by,status)
  values(p_customer_name,p_location,p_reference,nullif(p_phone,''),p_problem,p_actor_id,'open')
  returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details)
  values(v_ticket.id,p_actor_id,'created',jsonb_build_object('customer_name',p_customer_name,'location',p_location,'reference',p_reference,'phone',p_phone,'problem',p_problem));
  return to_jsonb(v_ticket);
 end if;
 select * into v_ticket from public.evo_interventions where id=p_ticket_id for update;
 if not found then raise exception 'Tiketa nuk u gjet.' using errcode='P0002'; end if;
 if p_action='claim' then
  if exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Administratori nuk mund ta marrë tiketën.'; end if;
  if v_ticket.status<>'open' then raise exception 'Tiketa nuk është më e hapur.'; end if;
  if v_ticket.claimed_by is not null and v_ticket.claimed_by<>p_actor_id then raise exception 'Këtë intervenim e ka marrë tashmë një punëtor tjetër.'; end if;
  if v_ticket.claimed_by is null then
   update public.evo_interventions set claimed_by=p_actor_id,claimed_at=v_now where id=p_ticket_id returning * into v_ticket;
   insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'claimed',jsonb_build_object('worker_name',p_worker_name));
  end if;
  return to_jsonb(v_ticket);
 elsif p_action='close' then
  if v_ticket.status<>'open' then raise exception 'Tiketa është mbyllur më parë.'; end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') and v_ticket.claimed_by is distinct from p_actor_id then raise exception 'Së pari merre përsipër këtë intervenim.'; end if;
  update public.evo_interventions set customer_name=p_customer_name,work_done=p_work_done,expenses=p_expenses,closed_by=p_actor_id,closed_at=v_now,status='closed' where id=p_ticket_id returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'closed',jsonb_build_object('customer_name',p_customer_name,'work_done',p_work_done,'expenses',p_expenses,'worker_name',p_worker_name,'closed_at',v_now));
  return to_jsonb(v_ticket);
 elsif p_action='reopen' then
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Vetëm administratori mund ta rihapë tiketën.'; end if;
  if v_ticket.status<>'closed' then raise exception 'Tiketa nuk është e mbyllur.'; end if;
  v_previous_work:=v_ticket.work_done;v_previous_expenses:=v_ticket.expenses;
  update public.evo_interventions set status='open',closed_by=null,closed_at=null,work_done=null,expenses=null where id=p_ticket_id returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'reopened',jsonb_build_object('previous_work_done',v_previous_work,'previous_expenses',v_previous_expenses));
  return to_jsonb(v_ticket);
 end if;
 raise exception 'Veprimi nuk njihet.';
end;
$$;


ALTER FUNCTION "public"."evo_intervention_mutate"("p_action" "text", "p_ticket_id" "uuid", "p_actor_id" "uuid", "p_customer_name" "text", "p_location" "text", "p_reference" "text", "p_phone" "text", "p_problem" "text", "p_work_done" "text", "p_expenses" numeric, "p_worker_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_link_report_line_to_contract"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_project_id uuid;
  v_project_contract_id uuid;
  v_position_contract_item_id uuid;
  v_position_unit text;
  v_contract_item_id uuid;
  v_contract_unit text;
  v_contract_price numeric;
  v_report_unit_key text;
  v_contract_unit_key text;
  v_included_aerial_accessory boolean := false;
begin
  if not private.is_admin() and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    new.unit_price := null;
    new.approved_unit_price := null;
    new.approved_quantity := null;
  end if;

  select r.project_id into v_project_id
  from public.evo_gpon_reports r where r.id = new.report_id;
  if v_project_id is null then raise exception 'Raporti GPON nuk u gjet.'; end if;

  select p.contract_id into v_project_contract_id
  from public.projects p where p.id = v_project_id;

  if new.position_id is not null then
    select pp.contract_item_id, pp.unit
      into v_position_contract_item_id, v_position_unit
    from public.project_positions pp
    where pp.id = new.position_id and pp.project_id = v_project_id;
    if not found then raise exception 'Pozicioni nuk i përket projektit të raportit.'; end if;
    if nullif(trim(coalesce(new.unit,'')),'') is null then new.unit := v_position_unit; end if;
    v_contract_item_id := coalesce(new.contract_item_id, v_position_contract_item_id);
  else
    v_contract_item_id := new.contract_item_id;
  end if;

  if v_contract_item_id is not null then
    select ci.unit, ci.unit_price into v_contract_unit, v_contract_price
    from public.evo_contract_items ci
    where ci.id = v_contract_item_id and ci.contract_id = v_project_contract_id;
    if not found then raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.'; end if;

    v_included_aerial_accessory :=
      v_contract_item_id = 'a40660b1-d9f6-461a-b1a1-9b201d3d577a'::uuid
      and upper(trim(coalesce(new.position_name,''))) in (
        'FUNDORE', 'KAPSE FLAT',
        'PAJISJE ANKORUESE ADSS',
        'PAJISJE ANKORUESE PËR FLET'
      );

    if v_included_aerial_accessory then
      -- These accessories are included in contract item 32.0's €/m rate;
      -- never assign a per-piece price or create a second charge.
      new.contract_item_id := v_contract_item_id;
      new.unit_price := null;
      new.approved_unit_price := null;
    else
      v_report_unit_key := case lower(trim(coalesce(new.unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(new.unit,''))) end;
      v_contract_unit_key := case lower(trim(coalesce(v_contract_unit,'')))
        when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
        when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
        else lower(trim(coalesce(v_contract_unit,''))) end;
      if v_report_unit_key <> v_contract_unit_key then
        raise exception 'Njësia e raportuar (%) nuk përputhet me njësinë e kontratës (%).', new.unit, v_contract_unit;
      end if;
      new.contract_item_id := v_contract_item_id;
      new.unit_price := v_contract_price;
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_link_report_line_to_contract"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_link_work_report_item_to_contract"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_catalog_id uuid;
  v_position_unit text;
  v_contract_item_id uuid;
  v_contract_unit text;
  v_price numeric;
  v_report_unit text;
  v_expected_unit text;
begin
  select wr.project_id into v_project_id from public.work_reports wr where wr.id=new.report_id;
  if v_project_id is null then raise exception 'Raporti i punës nuk u gjet.'; end if;
  select p.contract_id into v_contract_id from public.projects p where p.id=v_project_id;

  if new.position_id is not null then
    select wp.source_catalog_id,wp.unit into v_catalog_id,v_position_unit
    from public.work_positions wp where wp.id=new.position_id and (wp.is_active is distinct from false or (lower(btrim(wp.name))='fdb' and exists (select 1 from public.work_reports wr where wr.id=new.report_id and wr.source_intervention_task_id is not null)));
    if not found then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;
    if nullif(trim(coalesce(new.unit,'')),'') is null then new.unit:=v_position_unit; end if;
    if v_catalog_id is not null and v_contract_id is not null then
      select m.contract_item_id into v_contract_item_id
      from public.evo_catalog_contract_mappings m
      where m.catalog_item_id=v_catalog_id and m.contract_id=v_contract_id;
    end if;
  end if;

  v_contract_item_id:=coalesce(new.contract_item_id,v_contract_item_id);
  if v_contract_item_id is not null then
    select ci.unit,ci.unit_price into v_contract_unit,v_price
    from public.evo_contract_items ci
    where ci.id=v_contract_item_id and ci.contract_id=v_contract_id;
    if not found then raise exception 'Pozicioni kontraktual nuk i përket kontratës së projektit.'; end if;
    v_report_unit:=case lower(trim(coalesce(new.unit,'')))
      when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
      when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
      else lower(trim(coalesce(new.unit,''))) end;
    v_expected_unit:=case lower(trim(coalesce(v_contract_unit,'')))
      when 'm' then 'metër' when 'metra' then 'metër' when 'meter' then 'metër' when 'metre' then 'metër'
      when 'cop' then 'copë' when 'cope' then 'copë' when 'copë' then 'copë' when 'copa' then 'copë'
      else lower(trim(coalesce(v_contract_unit,''))) end;
    if v_report_unit<>v_expected_unit then
      raise exception 'Njësia e raportuar (%) nuk përputhet me kontratën (%).',new.unit,v_contract_unit;
    end if;
    new.contract_item_id:=v_contract_item_id;
    new.unit_price:=v_price;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_link_work_report_item_to_contract"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_match_contract_item_for_project_position"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
declare
 v_contract_id uuid; v_item_id uuid; v_price numeric; v_vat_included boolean;
 v_name text; v_unit text; v_matches integer;
begin
 select p.contract_id into v_contract_id from public.projects p where p.id=new.project_id;
 if v_contract_id is null then return new; end if;
 select coalesce(c.vat_included,false) into v_vat_included from public.evo_contracts c where c.id=v_contract_id;
 v_name:=lower(regexp_replace(trim(coalesce(new.name,'')),'[[:space:]]+',' ','g'));
 v_unit:=lower(trim(coalesce(new.unit,'')));
 v_item_id:=null; v_price:=null;
 if v_unit in ('m','metër','metra','meter','metre')
    and (v_name ~ '^(flet|flat)[[:space:]]*(2|4|8|12)[[:space:]]*(f|fije)$'
      or v_name ~ '^adss[[:space:]]*(1|2|4|6|8|12|16|24|36|48|72)[[:space:]]*(f|fije)$'
      or v_name ~ '^shtrirja e kabllos (optike )?ajrore.*')
 then
   select count(*),(array_agg(ci.id))[1],(array_agg(ci.unit_price))[1]
     into v_matches,v_item_id,v_price
   from public.evo_contract_items ci
   where ci.contract_id=v_contract_id and ci.item_code='32.0'
     and lower(trim(ci.unit)) in ('m','metër','metra','meter','metre');
   if v_matches<>1 then v_item_id:=null; v_price:=null; end if;
 else
   if v_name ~ '^adss[[:space:]]*(12|24|48|72)[[:space:]]*f$' then
     select count(*),(array_agg(id))[1],(array_agg(unit_price))[1] into v_matches,v_item_id,v_price
     from public.evo_contract_items where contract_id=v_contract_id and item_code='32.0'
       and lower(trim(unit)) in ('metër','meter','metre','m');
     if v_matches<>1 then v_item_id:=null; v_price:=null; end if;
   end if;
 end if;
 if v_item_id is not null then
   new.contract_item_id:=v_item_id;
   insert into public.project_position_prices(project_position_id,unit_price,price_basis,updated_at)
   values(new.id,v_price,case when v_vat_included then 'with_vat' else 'without_vat' end,now())
   on conflict(project_position_id) do update set unit_price=excluded.unit_price,price_basis=excluded.price_basis,updated_at=now();
 end if;
 return new;
end;
$_$;


ALTER FUNCTION "public"."evo_match_contract_item_for_project_position"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_prevent_audit_mutation"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
BEGIN
  RAISE EXCEPTION 'EVO audit history is append-only';
END;
$$;


ALTER FUNCTION "public"."evo_prevent_audit_mutation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_prevent_project_physical_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  raise exception 'Projektet nuk fshihen fizikisht. Përdor arkivimin për të ruajtur historikun dhe lidhjet financiare.';
end;
$$;


ALTER FUNCTION "public"."evo_prevent_project_physical_delete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_project_closeout_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if new.status in ('completed','archived') and old.status not in ('completed','archived') then
    if exists (
      select 1
      from public.evo_priority_tasks t
      where t.project_id = old.id and t.is_active = true
    ) then
      raise exception 'Projekti ka intervenime të hapura. Përfundo ose anulo intervenimet para mbylljes.';
    end if;

    if exists (
      select 1
      from public.evo_installation_batches b
      join public.evo_installations i on i.batch_id = b.id
      where b.project_id = old.id
        and i.status in ('available','claimed','in_progress')
    ) then
      raise exception 'Projekti ka instalime të hapura. Përfundo ose liro porositë para mbylljes.';
    end if;

    if exists (
      select 1 from public.work_reports r
      where r.project_id = old.id and r.status = 'pending'
    ) then
      raise exception 'Projekti ka raporte pune në pritje të verifikimit.';
    end if;

    if exists (
      select 1 from public.evo_gpon_reports g
      where g.project_id = old.id and g.status = 'pending'
    ) then
      raise exception 'Projekti ka raporte GPON në pritje të verifikimit.';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_project_closeout_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_project_lifecycle_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
 if tg_table_name='projects' then
  if tg_op='INSERT' then
   new.project_number:=coalesce(new.project_number,nextval('public.evo_project_number_seq'));
   new.opened_at:=coalesce(new.opened_at,now());
   if new.status in ('completed','archived') then new.closed_at:=coalesce(new.closed_at,now()); end if;
  else
   if old.status in ('completed','archived') and new.status not in ('completed','archived') then
    new.closed_at:=null;
   elsif old.status not in ('completed','archived') and new.status in ('completed','archived') then
    new.closed_at:=coalesce(new.closed_at,now());
   end if;
  end if;
  return new;
 end if;
 if tg_op='INSERT' then
  if exists(select 1 from public.projects where id=new.project_id and status in ('completed','archived')) then
   raise exception 'Projekti është i mbyllur. Raportimi i ri nuk lejohet.';
  end if;
 end if;
 return new;
end $$;


ALTER FUNCTION "public"."evo_project_lifecycle_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_protect_project_work_entry_finance"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not coalesce((select private.is_admin()), false) then
    new.approved_unit_price_snapshot := null;
    new.approved_total_snapshot := null;
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."evo_protect_project_work_entry_finance"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_publish_installation_batch"("p_batch_id" "uuid", "p_admin_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_role text; v_now timestamptz:=now(); v_count integer;
begin
 select role into v_role from public.profiles where id=p_admin_id and is_active=true;
 if v_role is distinct from 'admin' then raise exception 'Vetëm drejtori mund të publikojë instalimet.'; end if;
 perform 1 from public.evo_installation_batches where id=p_batch_id for update;
 if not found then raise exception 'Lista nuk u gjet.'; end if;
 update public.evo_installations set published_at=v_now,updated_at=v_now
 where batch_id=p_batch_id and published_at is null;
 get diagnostics v_count=row_count;
 update public.evo_installation_batches set is_published=true,published_at=coalesce(published_at,v_now)
 where id=p_batch_id;
 return v_count;
end; $$;


ALTER FUNCTION "public"."evo_publish_installation_batch"("p_batch_id" "uuid", "p_admin_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_release_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_note" "text" DEFAULT ''::"text") RETURNS "public"."evo_installations"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_old public.evo_installations%rowtype;
  v_new public.evo_installations%rowtype;
  v_role text;
begin
  select role into v_role
  from public.profiles
  where id = p_admin_id and is_active = true;

  if v_role is distinct from 'admin' then
    raise exception 'Vetëm drejtori aktiv mund ta lirojë instalimin.';
  end if;

  select * into v_old
  from public.evo_installations
  where id = p_installation_id
  for update;

  if not found then raise exception 'Instalimi nuk u gjet.'; end if;
  if v_old.status not in ('claimed', 'in_progress') or v_old.claimed_by is null then
    raise exception 'Vetëm instalimet e marra ose në proces mund të lirohen.';
  end if;

  update public.evo_installations
  set status = 'available',
      claimed_by = null,
      claimed_at = null,
      completed_at = null,
      comment = '',
      updated_at = now()
  where id = p_installation_id
  returning * into v_new;

  insert into public.evo_installation_events
    (installation_id, actor_id, event_type, old_status, new_status, comment)
  values
    (p_installation_id, p_admin_id, 'released', v_old.status, 'available',
     left(coalesce(nullif(btrim(p_note), ''), 'Drejtori e liroi instalimin dhe e ktheu në listën e lirë.'), 4000)
     || ' Punëtori paraprak: ' || coalesce(v_old.claimed_by::text, '—'));

  return v_new;
end;
$$;


ALTER FUNCTION "public"."evo_release_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_reopen_installation"("p_installation_id" "uuid", "p_admin_id" "uuid") RETURNS "public"."evo_installations"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_old public.evo_installations; v_new public.evo_installations; v_role text;
begin
 select role into v_role from public.profiles where id=p_admin_id and is_active=true;
 if v_role is distinct from 'admin' then raise exception 'Vetëm drejtori mund të rihapë porosinë.'; end if;
 select * into v_old from public.evo_installations where id=p_installation_id for update;
 if not found then raise exception 'Porosia nuk u gjet.'; end if;
 if v_old.status='available' then raise exception 'Porosia është tashmë e hapur.'; end if;
 update public.evo_installations set status='available',claimed_by=null,claimed_at=null,completed_at=null,comment='',updated_at=now()
 where id=p_installation_id returning * into v_new;
 insert into public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status)
 values(p_installation_id,p_admin_id,'reopened',v_old.status,'available');
 return v_new;
end; $$;


ALTER FUNCTION "public"."evo_reopen_installation"("p_installation_id" "uuid", "p_admin_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_reset_work_reports"("p_period_label" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_admin uuid := auth.uid();
  v_report_count integer := 0;
  v_item_count integer := 0;
  v_data jsonb;
  v_period text := left(
    trim(coalesce(p_period_label, 'Mbyllje mujore')), 80
  );
begin
  if v_admin is null or not exists (
    select 1
    from public.profiles
    where id = v_admin
      and role = 'admin'
      and is_active is distinct from false
  ) then
    raise exception 'Vetëm administratori aktiv mund ta kryejë reset-in.';
  end if;

  perform id from public.work_reports for update;

  select count(*) into v_report_count
  from public.work_reports;

  select count(*) into v_item_count
  from public.work_report_items;

  if v_report_count = 0 then
    return jsonb_build_object(
      'ok', true,
      'report_count', 0,
      'item_count', 0,
      'message', 'Nuk ka punime aktive për t’u pastruar.'
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'report', to_jsonb(r),
        'items', coalesce((
          select jsonb_agg(to_jsonb(i))
          from public.work_report_items i
          where i.report_id = r.id
        ), '[]'::jsonb)
      )
      order by r.report_date, r.created_at
    ),
    '[]'::jsonb
  )
  into v_data
  from public.work_reports r;

  insert into public.work_reports_archive (
    period_label,
    report_count,
    item_count,
    archived_by,
    archive_data
  )
  values (
    v_period,
    v_report_count,
    v_item_count,
    v_admin,
    v_data
  );

  -- Explicit WHERE clauses for Supabase safety checks
  delete from public.work_report_items where true;
  delete from public.work_reports where true;

  return jsonb_build_object(
    'ok', true,
    'report_count', v_report_count,
    'item_count', v_item_count,
    'period_label', v_period
  );
end;
$$;


ALTER FUNCTION "public"."evo_reset_work_reports"("p_period_label" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_review_intervention_expense_report"("p_report_id" "uuid", "p_admin_id" "uuid", "p_decision" "text", "p_note" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_report public.evo_intervention_expense_reports%rowtype;
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_missing integer;
  v_posted integer := 0;
begin
  if p_report_id is null or p_admin_id is null or p_decision not in ('approved','rejected')
     or length(coalesce(p_note,''))>2000 then raise exception 'Vendimi ose të dhënat e verifikimit nuk janë të vlefshme.'; end if;
  if not exists(select 1 from public.profiles where id=p_admin_id and role='admin' and is_active is distinct from false) then
    raise exception 'Vetëm administratori aktiv mund të verifikojë raportin.';
  end if;
  select * into v_report from public.evo_intervention_expense_reports where id=p_report_id for update;
  if not found then raise exception 'Raporti nuk u gjet.'; end if;
  if v_report.status in ('approved','rejected') then return jsonb_build_object('ok',true,'already_reviewed',true,'status',v_report.status); end if;
  if p_decision='rejected' then
    update public.evo_intervention_expense_reports set status='rejected',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note=nullif(trim(coalesce(p_note,'')),''),updated_at=now() where id=p_report_id;
    return jsonb_build_object('ok',true,'status','rejected','billing_posted',0);
  end if;
  select * into v_task from public.evo_priority_tasks where id=v_report.priority_task_id;
  select * into v_project from public.projects where id=v_task.project_id;
  if v_task.id is null or v_project.id is null or v_project.contract_id is null then
    update public.evo_intervention_expense_reports set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note='Mungon lidhja e projektit me kontratën. Lidhja financiare kërkon verifikim manual.',updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','billing_posted',0);
  end if;
  select count(*) into v_missing
  from public.evo_intervention_expense_report_items i
  left join public.work_positions wp on wp.id=i.position_id
  left join lateral (
    select count(*) matches from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and lower(trim(ci.unit))=lower(trim(wp.unit)) and lower(trim(wp.unit))=lower(trim(i.unit))
  ) matched on true
  where i.report_id=p_report_id and (wp.id is null or wp.source_catalog_id is null or coalesce(matched.matches,0)<>1);
  if v_missing>0 then
    update public.evo_intervention_expense_reports set status='review_required',reviewed_by=p_admin_id,reviewed_at=now(),
      review_note='Një ose më shumë pozicione nuk kanë lidhje unike me kontratën ose njësia nuk përputhet. Kërkohet verifikim manual.',updated_at=now()
    where id=p_report_id;
    return jsonb_build_object('ok',true,'status','review_required','unmapped_lines',v_missing,'billing_posted',0);
  end if;
  update public.evo_intervention_expense_report_items i
  set unit_price_snapshot=ci.unit_price
  from public.work_positions wp
  join public.evo_catalog_contract_mappings m on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id and lower(trim(ci.unit))=lower(trim(wp.unit))
  where i.report_id=p_report_id and wp.id=i.position_id
    and lower(trim(wp.unit))=lower(trim(i.unit)) and i.unit_price_snapshot=0;
  update public.evo_intervention_expense_reports
  set calculated_total=(select coalesce(round(sum(i.quantity*i.unit_price_snapshot),2),0)
    from public.evo_intervention_expense_report_items i where i.report_id=p_report_id),updated_at=now()
  where id=p_report_id;

  insert into public.evo_billing_entries
    (source_module,source_record_id,source_line_key,project_id,contract_id,contract_item_id,item_code,
     description_snapshot,unit_snapshot,quantity,unit_price_snapshot,billing_status)
  select 'intervention_expense',v_report.id,i.id::text,v_project.id,v_project.contract_id,ci.id,ci.item_code,
    ci.description,ci.unit,i.quantity,i.unit_price_snapshot,'posted'
  from public.evo_intervention_expense_report_items i
  join public.work_positions wp on wp.id=i.position_id
  join public.evo_catalog_contract_mappings m on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit)) and lower(trim(wp.unit))=lower(trim(i.unit))
  where i.report_id=p_report_id
  on conflict (source_module,source_record_id,source_line_key) do nothing;
  get diagnostics v_posted = row_count;
  update public.evo_intervention_expense_reports set status='approved',reviewed_by=p_admin_id,reviewed_at=now(),
    review_note=nullif(trim(coalesce(p_note,'')),''),updated_at=now() where id=p_report_id;
  return jsonb_build_object('ok',true,'status','approved','billing_posted',v_posted);
end;
$$;


ALTER FUNCTION "public"."evo_review_intervention_expense_report"("p_report_id" "uuid", "p_admin_id" "uuid", "p_decision" "text", "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_set_default_contract"("p_contract_id" "uuid", "p_note" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_old uuid;
  v_updated integer;
begin
  if not public.is_admin() then
    raise exception 'Vetëm administratori mund të ndryshojë kontratën aktive.';
  end if;
  if not exists (
    select 1 from public.evo_contracts
    where id=p_contract_id and status='active'
      and category='Punët ndërtimore dhe profesionale'
  ) then
    raise exception 'Kontrata e zgjedhur nuk është aktive ose nuk është e kategorisë së lejuar.';
  end if;

  select default_contract_id into v_old
  from public.evo_contract_settings where singleton=true for update;

  insert into public.evo_contract_settings(singleton,default_contract_id,updated_by,updated_at)
  values(true,p_contract_id,auth.uid(),now())
  on conflict(singleton) do update
    set default_contract_id=excluded.default_contract_id,
        updated_by=excluded.updated_by,updated_at=excluded.updated_at;

  if v_old is distinct from p_contract_id then
    insert into public.evo_contract_default_history(old_contract_id,new_contract_id,changed_by,note)
    values(v_old,p_contract_id,auth.uid(),nullif(trim(p_note),''));
  end if;

  update public.projects set contract_id=p_contract_id
  where status='active' and contract_id is distinct from p_contract_id;
  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'success',true,'default_contract_id',p_contract_id,
    'projects_updated',v_updated
  );
end;
$$;


ALTER FUNCTION "public"."evo_set_default_contract"("p_contract_id" "uuid", "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_submit_priority_intervention_expense_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_items" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_task public.evo_priority_tasks%rowtype;
  v_project public.projects%rowtype;
  v_report_id uuid;
  v_total numeric(14,2);
  v_count integer;
  v_unmapped integer;
begin
  if p_task_id is null or p_worker_id is null or jsonb_typeof(p_items)<>'array'
     or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>100 then
    raise exception 'Raporti duhet të ketë 1 deri në 100 pozicione.';
  end if;
  if not exists(select 1 from public.profiles where id=p_worker_id and role='worker' and is_active is distinct from false) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;
  select * into v_task from public.evo_priority_tasks where id=p_task_id for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_task.claimed_by is distinct from p_worker_id then raise exception 'Vetëm punëtori përgjegjës mund të raportojë punën.'; end if;
  if not v_task.is_active then raise exception 'Intervenimi është mbyllur; raporti nuk mund të ndryshohet.'; end if;
  select * into v_project from public.projects where id=v_task.project_id;
  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    where x.position_id is null or x.quantity is null or x.quantity<=0 or x.quantity>100000000
      or nullif(trim(coalesce(x.unit,'')),'') is null or length(x.unit)>40 or length(coalesce(x.description,''))>1000
  ) then raise exception 'Pozicionet, sasitë ose njësitë nuk janë të vlefshme.'; end if;
  select count(*) into v_count from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
  if v_count<>jsonb_array_length(p_items) then raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.'; end if;
  if exists(
    select 1 from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
    left join public.work_positions wp on wp.id=x.position_id and wp.is_active is distinct from false
    where wp.id is null
  ) then raise exception 'Pozicioni nuk ekziston ose nuk është aktiv.'; end if;
  select id into v_report_id from public.evo_intervention_expense_reports where priority_task_id=p_task_id;
  if v_report_id is not null then return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',true); end if;

  select count(*) into v_unmapped
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  left join lateral (
    select count(*) matches
    from public.evo_catalog_contract_mappings m
    join public.evo_contract_items ci on ci.id=m.contract_item_id
    where m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      and lower(trim(ci.unit))=lower(trim(wp.unit))
      and lower(trim(wp.unit))=lower(trim(x.unit))
  ) matched on true
  where v_project.contract_id is null or wp.source_catalog_id is null or coalesce(matched.matches,0)<>1;

  select round(sum(x.quantity*ci.unit_price),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text)
  join public.work_positions wp on wp.id=x.position_id
  join public.evo_catalog_contract_mappings m on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
  join public.evo_contract_items ci on ci.id=m.contract_item_id
    and lower(trim(ci.unit))=lower(trim(wp.unit)) and lower(trim(wp.unit))=lower(trim(x.unit));

  insert into public.evo_intervention_expense_reports(priority_task_id,worker_id,status,calculated_total,review_note)
  values(p_task_id,p_worker_id,case when v_unmapped>0 then 'review_required' else 'pending' end,
    coalesce(v_total,0),case when v_unmapped>0 then 'Një ose më shumë pozicione kërkojnë lidhje manuale me kontratën ose kontroll të njësisë.' else null end)
  returning id into v_report_id;

  insert into public.evo_intervention_expense_report_items(report_id,position_id,quantity,unit,description,unit_price_snapshot)
  select v_report_id,x.position_id,x.quantity,trim(x.unit),left(coalesce(x.description,''),1000),
    coalesce((
      select ci.unit_price from public.work_positions wp
      join public.evo_catalog_contract_mappings m on m.catalog_item_id=wp.source_catalog_id and m.contract_id=v_project.contract_id
      join public.evo_contract_items ci on ci.id=m.contract_item_id
      where wp.id=x.position_id and lower(trim(ci.unit))=lower(trim(wp.unit))
        and lower(trim(wp.unit))=lower(trim(x.unit)) limit 1
    ),0)
  from jsonb_to_recordset(p_items) as x(position_id uuid,quantity numeric,unit text,description text);
  return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',false,'review_required',v_unmapped>0);
end;
$$;


ALTER FUNCTION "public"."evo_submit_priority_intervention_expense_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_items" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_sync_gpon_qualification_position"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_project_id uuid;
  v_name text;
  v_unit text;
  v_category text;
  v_qualification_id uuid;
  v_project_position_id uuid;
BEGIN
  SELECT r.project_id INTO v_project_id
  FROM public.evo_gpon_reports r
  WHERE r.id = NEW.report_id;

  IF v_project_id IS NULL THEN
    RAISE EXCEPTION 'GPON report % has no project; qualification mapping aborted', NEW.report_id;
  END IF;

  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.position_name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');
  v_category := NULLIF(trim(coalesce(NEW.category,'')), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  -- Serialize creation for the same project/name/unit to prevent duplicate catalog rows.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_project_id::text || '|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  -- Match an exact qualification position first. Different names or units are never merged.
  SELECT p.id INTO v_qualification_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_qualification_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, v_category, v_unit)
    RETURNING id INTO v_qualification_id;
  END IF;

  -- Ensure the project has a persistent position linked to the qualification catalog.
  SELECT pp.id INTO v_project_position_id
  FROM public.project_positions pp
  WHERE pp.project_id = v_project_id
    AND lower(trim(pp.name)) = lower(v_name)
    AND lower(trim(pp.unit)) = lower(v_unit)
  ORDER BY pp.created_at, pp.id
  LIMIT 1;

  IF v_project_position_id IS NULL THEN
    INSERT INTO public.project_positions
      (project_id, name, category, unit, qualification_position_id, is_active)
    VALUES
      (v_project_id, v_name, v_category, v_unit, v_qualification_id, true)
    RETURNING id INTO v_project_position_id;
  ELSE
    UPDATE public.project_positions
    SET qualification_position_id = coalesce(qualification_position_id, v_qualification_id),
        category = coalesce(category, v_category),
        updated_at = now()
    WHERE id = v_project_position_id;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."evo_sync_gpon_qualification_position"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_sync_installation_billing"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_combined_item public.evo_contract_items%rowtype;
begin
  if tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = now()
     where source_module = 'installation'
       and source_record_id = new.id
       and billing_status = 'posted';
    return new;
  end if;

  if new.status <> 'completed' or (tg_op = 'UPDATE' and old.status = 'completed') then
    return new;
  end if;

  select b.project_id, p.contract_id
    into v_project_id, v_contract_id
    from public.evo_installation_batches b
    join public.projects p on p.id = b.project_id
   where b.id = new.batch_id;

  if v_project_id is null or v_contract_id is null then
    raise exception 'Faturimi nuk u krijua: projekti ose kontrata e instalimit mungon.';
  end if;

  select * into v_combined_item
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '42.0'
     and unit = 'konsumator';

  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni i kombinuar 42.0 mungon në kontratën e projektit.';
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('installation', new.id, '42.0+43.0', v_project_id, v_contract_id,
     v_combined_item.id, '42.0+43.0',
     'Instalim i plotë i klientit (bashkim i pozicioneve 42.0 + 43.0)',
     'konsumator', 1, 39.50, 'posted', now(), null)
  on conflict (source_module, source_record_id, source_line_key)
  do update set
    project_id = excluded.project_id,
    contract_id = excluded.contract_id,
    contract_item_id = excluded.contract_item_id,
    item_code = excluded.item_code,
    description_snapshot = excluded.description_snapshot,
    unit_snapshot = excluded.unit_snapshot,
    quantity = 1,
    unit_price_snapshot = 39.50,
    billing_status = 'posted',
    posted_at = now(),
    voided_at = null;

  return new;
end;
$$;


ALTER FUNCTION "public"."evo_sync_installation_billing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_sync_project_qualification_position"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_name text;
  v_unit text;
  v_position_id uuid;
BEGIN
  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('project|' || lower(NEW.project_id::text) || '|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  SELECT p.id INTO v_position_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_position_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, NEW.category, v_unit)
    RETURNING id INTO v_position_id;
  END IF;

  NEW.qualification_position_id := coalesce(NEW.qualification_position_id, v_position_id);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."evo_sync_project_qualification_position"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_sync_work_qualification_position"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_name text;
  v_unit text;
  v_qualification_id uuid;
BEGIN
  v_name := NULLIF(regexp_replace(trim(coalesce(NEW.name,'')), '[[:space:]]+', ' ', 'g'), '');
  v_unit := NULLIF(regexp_replace(trim(coalesce(NEW.unit,'')), '[[:space:]]+', ' ', 'g'), '');

  IF v_name IS NULL OR v_unit IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('work|' || lower(v_name) || '|' || lower(v_unit), 0)
  );

  SELECT p.id INTO v_qualification_id
  FROM public.positions p
  WHERE lower(trim(p.name)) = lower(v_name)
    AND lower(trim(p.unit)) = lower(v_unit)
  ORDER BY p.created_at, p.id
  LIMIT 1;

  IF v_qualification_id IS NULL THEN
    INSERT INTO public.positions(name, category, unit)
    VALUES (v_name, NEW.category, v_unit)
    RETURNING id INTO v_qualification_id;
  END IF;

  NEW.qualification_position_id := coalesce(NEW.qualification_position_id, v_qualification_id);
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."evo_sync_work_qualification_position"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_update_installation_status"("p_installation_id" "uuid", "p_worker_id" "uuid", "p_status" "text", "p_comment" "text" DEFAULT ''::"text") RETURNS "public"."evo_installations"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_old public.evo_installations; v_new public.evo_installations; v_role text;
begin
 select role into v_role from public.profiles where id=p_worker_id and is_active=true;
 if v_role is distinct from 'worker' then raise exception 'Llogaria e punëtorit nuk është aktive.'; end if;
 if p_status not in ('in_progress','completed','not_possible') then raise exception 'Status i pavlefshëm.'; end if;
 if p_status='not_possible' and coalesce(btrim(p_comment),'')='' then raise exception 'Shkruaj arsyen pse instalimi nuk bëhet.'; end if;
 select * into v_old from public.evo_installations where id=p_installation_id for update;
 if not found or v_old.claimed_by is distinct from p_worker_id then raise exception 'Ky instalim nuk është marrë nga llogaria jote.'; end if;
 if v_old.status not in ('claimed','in_progress') then raise exception 'Instalimi është mbyllur ose statusi nuk lejon ndryshim.'; end if;
 update public.evo_installations set status=p_status,comment=coalesce(p_comment,''),updated_at=now(),
 completed_at=case when p_status in ('completed','not_possible') then now() else null end
 where id=p_installation_id returning * into v_new;
 insert into public.evo_installation_events(installation_id,actor_id,event_type,old_status,new_status,comment)
 values(p_installation_id,p_worker_id,'status_changed',v_old.status,p_status,coalesce(p_comment,''));
 return v_new;
end; $$;


ALTER FUNCTION "public"."evo_update_installation_status"("p_installation_id" "uuid", "p_worker_id" "uuid", "p_status" "text", "p_comment" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."evo_validate_work_report_contract_pricing"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    if exists (
      select 1
      from public.work_report_items i
      join public.work_positions wp on wp.id = i.position_id
      join public.work_reports wr on wr.id = i.report_id
      join public.projects p on p.id = wr.project_id
      join public.evo_catalog_contract_mappings m
        on m.catalog_item_id = wp.source_catalog_id
       and m.contract_id = p.contract_id
      where i.report_id = new.id
        and i.contract_item_id is null
    ) then
      raise exception 'Raporti ka pozicione me kontratë të pambështetur. Rihapeni dhe ruani rreshtat para aprovimit.';
    end if;
    if exists (
      select 1 from public.work_report_items i
      where i.report_id = new.id and i.unit_price is null
    ) then
      raise exception 'Raporti ka rreshta pa çmim të verifikuar; nuk mund të aprovohet.';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."evo_validate_work_report_contract_pricing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', '')
    );
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
        AND is_active = TRUE
    );
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."release_evo_priority_task"("p_task_id" "uuid", "p_admin_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_role text;
  v_task public.evo_priority_tasks%rowtype;
  v_update public.evo_priority_task_updates%rowtype;
begin
  select role into v_role
  from public.profiles
  where id = p_admin_id and is_active = true;
  if v_role is distinct from 'admin' then
    raise exception 'Vetëm drejtori mund ta lirojë detyrën.';
  end if;

  select * into v_task
  from public.evo_priority_tasks
  where id = p_task_id
  for update;
  if not found then raise exception 'Detyra nuk u gjet.'; end if;
  if v_task.is_active is not true then raise exception 'Detyra është përfunduar ose çaktivizuar.'; end if;
  if v_task.claimed_by is null then raise exception 'Detyra është tashmë e lirë.'; end if;

  select * into v_update
  from public.evo_priority_task_updates
  where task_id = p_task_id and worker_id = v_task.claimed_by
  limit 1;

  insert into public.evo_priority_task_events
    (task_id, actor_id, worker_id, event_type, previous_status, note)
  values
    (p_task_id, p_admin_id, v_task.claimed_by, 'released', v_update.status,
     'Drejtori e liroi detyrën dhe e ktheu në dispozicion të punëtorëve.');

  update public.evo_priority_task_updates
  set status = 'new',
      accepted_at = null,
      started_at = null,
      completed_at = null,
      completion_comment = '',
      updated_at = now()
  where task_id = p_task_id and worker_id = v_task.claimed_by;

  update public.evo_priority_tasks
  set claimed_by = null, claimed_at = null
  where id = p_task_id;

  return jsonb_build_object(
    'ok', true,
    'task_id', p_task_id,
    'released_worker_id', v_task.claimed_by,
    'previous_status', v_update.status,
    'status', 'available'
  );
end;
$$;


ALTER FUNCTION "public"."release_evo_priority_task"("p_task_id" "uuid", "p_admin_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_report_item_unit_price"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if new.unit_price is null then
    select wpp.price
      into new.unit_price
      from public.work_position_prices wpp
     where wpp.position_id = new.position_id
     order by wpp.updated_at desc nulls last
     limit 1;
  end if;

  if new.unit_price is null then
    select lc.price_with_vat
      into new.unit_price
      from public.work_positions wp
      join public.lot4_ferizaj_catalog lc on lc.id = wp.source_catalog_id
     where wp.id = new.position_id
       and wp.is_active is distinct from false;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."set_report_item_unit_price"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_gpon_report_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "position_id" "uuid",
    "position_code" "text",
    "position_name" "text" NOT NULL,
    "category" "text",
    "unit" "text" NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "unit_price" numeric(14,4),
    "note" "text",
    "approved_quantity" numeric(14,3),
    "approved_unit_price" numeric(14,4),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "offered_quantity" numeric(14,3),
    "source_report_item_id" "uuid",
    "contract_item_id" "uuid",
    CONSTRAINT "evo_gpon_report_items_approved_quantity_check" CHECK ((("approved_quantity" IS NULL) OR ("approved_quantity" >= (0)::numeric))),
    CONSTRAINT "evo_gpon_report_items_approved_unit_price_check" CHECK ((("approved_unit_price" IS NULL) OR ("approved_unit_price" >= (0)::numeric))),
    CONSTRAINT "evo_gpon_report_items_offered_quantity_check" CHECK ((("offered_quantity" IS NULL) OR ("offered_quantity" >= (0)::numeric))),
    CONSTRAINT "evo_gpon_report_items_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_gpon_report_items_unit_price_check" CHECK ((("unit_price" IS NULL) OR ("unit_price" >= (0)::numeric)))
);


ALTER TABLE "public"."evo_gpon_report_items" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_admin_gpon_report_items" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "report_id",
    "position_id",
    "position_code",
    "position_name",
    "category",
    "unit",
    "quantity",
    "unit_price",
    "note",
    "approved_quantity",
    "approved_unit_price",
    "created_at",
    "offered_quantity",
    "source_report_item_id",
    "contract_item_id"
   FROM "public"."evo_gpon_report_items" "i"
  WHERE "private"."is_admin"();


ALTER VIEW "public"."evo_admin_gpon_report_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text",
    "full_name" "text",
    "phone" "text",
    "role" "text" DEFAULT 'worker'::"text" NOT NULL,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "profiles_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'worker'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."project_work_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "project_position_id" "uuid" NOT NULL,
    "worker_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "work_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "location" "text",
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_report_item_id" "uuid",
    "approved_unit_price_snapshot" numeric(18,4),
    "approved_total_snapshot" numeric(18,2),
    CONSTRAINT "project_work_entries_quantity_check" CHECK (("quantity" > (0)::numeric))
);


ALTER TABLE "public"."project_work_entries" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_admin_project_work_entries" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "project_id",
    "project_position_id",
    "worker_id",
    "work_date",
    "quantity",
    "location",
    "note",
    "created_at",
    "source_report_item_id",
    "approved_unit_price_snapshot",
    "approved_total_snapshot"
   FROM "public"."project_work_entries" "pe"
  WHERE (EXISTS ( SELECT 1
           FROM "public"."profiles" "p"
          WHERE (("p"."id" = "auth"."uid"()) AND ("p"."role" = 'admin'::"text") AND ("p"."is_active" = true))));


ALTER VIEW "public"."evo_admin_project_work_entries" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_admin_work_report_items" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "report_id",
    "position_id",
    "quantity",
    "unit",
    "description",
    "created_at",
    "unit_price",
    "contract_item_id"
   FROM "private"."evo_admin_list_work_report_items"() "evo_admin_list_work_report_items"("id", "report_id", "position_id", "quantity", "unit", "description", "created_at", "unit_price", "contract_item_id");


ALTER VIEW "public"."evo_admin_work_report_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."work_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "project_id" "uuid" NOT NULL,
    "report_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_note" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "client_submission_id" "uuid",
    "source_intervention_task_id" "uuid",
    "calculated_total" numeric(14,2),
    "team_id" "uuid",
    CONSTRAINT "work_reports_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."work_reports" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_admin_work_reports" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "worker_id",
    "project_id",
    "report_date",
    "description",
    "status",
    "reviewed_by",
    "reviewed_at",
    "review_note",
    "created_at",
    "client_submission_id",
    "source_intervention_task_id",
    "calculated_total"
   FROM "public"."work_reports" "wr"
  WHERE (EXISTS ( SELECT 1
           FROM "public"."profiles" "p"
          WHERE (("p"."id" = "auth"."uid"()) AND ("p"."role" = 'admin'::"text") AND ("p"."is_active" = true))));


ALTER VIEW "public"."evo_admin_work_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_billing_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source_module" "text" NOT NULL,
    "source_record_id" "uuid" NOT NULL,
    "source_line_key" "text" NOT NULL,
    "project_id" "uuid" NOT NULL,
    "contract_id" "uuid" NOT NULL,
    "contract_item_id" "uuid" NOT NULL,
    "item_code" "text" NOT NULL,
    "description_snapshot" "text" NOT NULL,
    "unit_snapshot" "text" NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "unit_price_snapshot" numeric(14,4) NOT NULL,
    "total_amount" numeric(14,2) GENERATED ALWAYS AS ("round"(("quantity" * "unit_price_snapshot"), 2)) STORED,
    "billing_status" "text" DEFAULT 'posted'::"text" NOT NULL,
    "posted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "voided_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_billing_entries_billing_status_check" CHECK (("billing_status" = ANY (ARRAY['posted'::"text", 'void'::"text"]))),
    CONSTRAINT "evo_billing_entries_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_billing_entries_unit_price_snapshot_check" CHECK (("unit_price_snapshot" >= (0)::numeric))
);


ALTER TABLE "public"."evo_billing_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_catalog_contract_mappings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "catalog_item_id" "uuid" NOT NULL,
    "contract_id" "uuid" NOT NULL,
    "contract_item_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."evo_catalog_contract_mappings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_change_audit" (
    "id" bigint NOT NULL,
    "table_name" "text" NOT NULL,
    "record_id" "text" NOT NULL,
    "operation" "text" NOT NULL,
    "actor_id" "uuid",
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "request_id" "text",
    "old_data" "jsonb",
    "new_data" "jsonb",
    CONSTRAINT "evo_change_audit_operation_check" CHECK (("operation" = ANY (ARRAY['INSERT'::"text", 'UPDATE'::"text", 'DELETE'::"text"])))
);


ALTER TABLE "public"."evo_change_audit" OWNER TO "postgres";


ALTER TABLE "public"."evo_change_audit" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."evo_change_audit_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."evo_contract_default_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "old_contract_id" "uuid",
    "new_contract_id" "uuid" NOT NULL,
    "changed_by" "uuid",
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "note" "text"
);


ALTER TABLE "public"."evo_contract_default_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_contract_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contract_id" "uuid" NOT NULL,
    "item_code" "text" NOT NULL,
    "position_no" "text",
    "description" "text" NOT NULL,
    "specification" "text",
    "unit" "text" NOT NULL,
    "estimated_quantity" numeric(14,3),
    "unit_price" numeric(14,4) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_contract_items_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."evo_contract_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_contract_settings" (
    "singleton" boolean DEFAULT true NOT NULL,
    "default_contract_id" "uuid" NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_contract_settings_singleton_check" CHECK ("singleton")
);


ALTER TABLE "public"."evo_contract_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_contracts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "contract_code" "text" NOT NULL,
    "title" "text" NOT NULL,
    "client_name" "text" NOT NULL,
    "category" "text" NOT NULL,
    "source_file" "text",
    "contract_total_gross" numeric(14,2),
    "currency" "text" DEFAULT 'EUR'::"text" NOT NULL,
    "vat_included" boolean DEFAULT true NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_contracts_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'closed'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."evo_contracts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_daily_report_opens" (
    "id" bigint NOT NULL,
    "report_id" "uuid" NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "opened_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."evo_daily_report_opens" OWNER TO "postgres";


ALTER TABLE "public"."evo_daily_report_opens" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."evo_daily_report_opens_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."evo_director_daily_report_status" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "completed_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_director_daily_report_status_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'completed'::"text"])))
);


ALTER TABLE "public"."evo_director_daily_report_status" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_director_daily_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_published" boolean DEFAULT true NOT NULL,
    "claimed_by" "uuid",
    "claimed_at" timestamp with time zone,
    CONSTRAINT "evo_director_daily_reports_body_check" CHECK ((("char_length"("body") >= 1) AND ("char_length"("body") <= 12000))),
    CONSTRAINT "evo_director_daily_reports_title_check" CHECK ((("char_length"("title") >= 2) AND ("char_length"("title") <= 160)))
);


ALTER TABLE "public"."evo_director_daily_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_gpon_expansion_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "work_date" "date" NOT NULL,
    "category" "text" NOT NULL,
    "item_name" "text" NOT NULL,
    "cable_type" "text",
    "quantity" numeric(14,3) DEFAULT 0 NOT NULL,
    "unit" "text" NOT NULL,
    "location" "text",
    "status" "text" DEFAULT 'completed'::"text" NOT NULL,
    "details" "text",
    "source_ref" "text" NOT NULL,
    "source_excerpt" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_gpon_expansion_records_category_check" CHECK (("category" = ANY (ARRAY['cable'::"text", 'joint'::"text", 'splice'::"text", 'fdb'::"text", 'ftb'::"text", 'splitter'::"text", 'infrastructure'::"text", 'equipment'::"text"]))),
    CONSTRAINT "evo_gpon_expansion_records_quantity_check" CHECK (("quantity" >= (0)::numeric)),
    CONSTRAINT "evo_gpon_expansion_records_status_check" CHECK (("status" = ANY (ARRAY['completed'::"text", 'pending'::"text", 'verify'::"text"])))
);


ALTER TABLE "public"."evo_gpon_expansion_records" OWNER TO "postgres";


COMMENT ON TABLE "public"."evo_gpon_expansion_records" IS 'Separate, non-financial evidence register for GPON network expansion projects. Excludes customer FTTH/drop installations.';



CREATE TABLE IF NOT EXISTS "public"."evo_gpon_finalization_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "finalization_id" "uuid" NOT NULL,
    "position_code" "text",
    "position_name" "text" NOT NULL,
    "category" "text",
    "unit" "text" NOT NULL,
    "approved_quantity" numeric(14,3) NOT NULL,
    "unit_price" numeric(14,4),
    "total" numeric(16,4),
    "source_report_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "offered_quantity" numeric(14,3),
    CONSTRAINT "evo_gpon_finalization_items_offered_quantity_check" CHECK ((("offered_quantity" IS NULL) OR ("offered_quantity" >= (0)::numeric)))
);


ALTER TABLE "public"."evo_gpon_finalization_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_gpon_finalizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "finalized_by" "uuid" NOT NULL,
    "finalized_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "title" "text" DEFAULT 'Kolaudimi final – Rahovica GPON'::"text" NOT NULL,
    "report_count" integer NOT NULL,
    "notes" "text"
);


ALTER TABLE "public"."evo_gpon_finalizations" OWNER TO "postgres";


COMMENT ON TABLE "public"."evo_gpon_finalizations" IS 'Snapshot i pandryshueshëm i kolaudimit final të projektit GPON.';



CREATE TABLE IF NOT EXISTS "public"."evo_gpon_report_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "actor_id" "uuid" NOT NULL,
    "action" "text" NOT NULL,
    "note" "text",
    "payload" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_gpon_report_events_action_check" CHECK (("action" = ANY (ARRAY['submitted'::"text", 'approved'::"text", 'returned'::"text", 'edited'::"text"])))
);


ALTER TABLE "public"."evo_gpon_report_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_gpon_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "report_date" "date" NOT NULL,
    "location" "text",
    "submitted_by" "uuid" NOT NULL,
    "submitter_name" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_report_id" "uuid",
    CONSTRAINT "evo_gpon_reports_status_check" CHECK (("status" = ANY (ARRAY['submitted'::"text", 'approved'::"text", 'returned'::"text"])))
);


ALTER TABLE "public"."evo_gpon_reports" OWNER TO "postgres";


COMMENT ON TABLE "public"."evo_gpon_reports" IS 'Raporte pune të dorëzuara për projektet e zgjerimit GPON; proces i ndarë nga instalimet e klientëve.';



CREATE TABLE IF NOT EXISTS "public"."evo_installation_batches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" DEFAULT 'Instalimet e ditës'::"text" NOT NULL,
    "source" "text" DEFAULT 'Telekomi'::"text" NOT NULL,
    "received_on" "date" DEFAULT ("timezone"('Europe/Pristina'::"text", "now"()))::"date" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone,
    "is_published" boolean DEFAULT false NOT NULL,
    "project_id" "uuid",
    "threshold_120_notified_at" timestamp with time zone,
    CONSTRAINT "evo_installation_batches_source_check" CHECK ((("char_length"("btrim"("source")) >= 2) AND ("char_length"("btrim"("source")) <= 120))),
    CONSTRAINT "evo_installation_batches_title_check" CHECK ((("char_length"("btrim"("title")) >= 2) AND ("char_length"("btrim"("title")) <= 160)))
);


ALTER TABLE "public"."evo_installation_batches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_installation_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "installation_id" "uuid" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "entry_type" "text" DEFAULT 'material'::"text" NOT NULL,
    "description" "text" NOT NULL,
    "quantity" numeric(12,3) DEFAULT 1 NOT NULL,
    "unit" "text" DEFAULT 'copë'::"text" NOT NULL,
    "amount" numeric(12,2),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_installation_entries_amount_check" CHECK ((("amount" IS NULL) OR ("amount" >= (0)::numeric))),
    CONSTRAINT "evo_installation_entries_description_check" CHECK ((("char_length"("btrim"("description")) >= 2) AND ("char_length"("btrim"("description")) <= 300))),
    CONSTRAINT "evo_installation_entries_entry_type_check" CHECK (("entry_type" = ANY (ARRAY['material'::"text", 'expense'::"text", 'work'::"text"]))),
    CONSTRAINT "evo_installation_entries_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_installation_entries_unit_check" CHECK ((("char_length"("unit") >= 1) AND ("char_length"("unit") <= 40)))
);


ALTER TABLE "public"."evo_installation_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_installation_events" (
    "id" bigint NOT NULL,
    "installation_id" "uuid" NOT NULL,
    "actor_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "old_status" "text",
    "new_status" "text",
    "comment" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_installation_events_comment_check" CHECK (("char_length"("comment") <= 4000)),
    CONSTRAINT "evo_installation_events_event_type_check" CHECK ((("char_length"("event_type") >= 2) AND ("char_length"("event_type") <= 60)))
);


ALTER TABLE "public"."evo_installation_events" OWNER TO "postgres";


ALTER TABLE "public"."evo_installation_events" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."evo_installation_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."evo_intervention_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "ticket_id" "uuid" NOT NULL,
    "actor_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "details" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_intervention_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['created'::"text", 'claimed'::"text", 'commented'::"text", 'closed'::"text", 'reopened'::"text"])))
);


ALTER TABLE "public"."evo_intervention_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_intervention_expense_report_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "position_id" "uuid" NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "unit" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "unit_price_snapshot" numeric(14,4) NOT NULL,
    "line_total" numeric(14,2) GENERATED ALWAYS AS ("round"(("quantity" * "unit_price_snapshot"), 2)) STORED,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_intervention_expense_report_items_description_check" CHECK (("char_length"("description") <= 1000)),
    CONSTRAINT "evo_intervention_expense_report_items_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_intervention_expense_report_items_unit_check" CHECK ((("char_length"("btrim"("unit")) >= 1) AND ("char_length"("btrim"("unit")) <= 40))),
    CONSTRAINT "evo_intervention_expense_report_items_unit_price_snapshot_check" CHECK (("unit_price_snapshot" >= (0)::numeric))
);


ALTER TABLE "public"."evo_intervention_expense_report_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_intervention_expense_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "priority_task_id" "uuid" NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_note" "text",
    "calculated_total" numeric(14,2) DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_intervention_expense_reports_calculated_total_check" CHECK (("calculated_total" >= (0)::numeric)),
    CONSTRAINT "evo_intervention_expense_reports_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text", 'review_required'::"text"])))
);


ALTER TABLE "public"."evo_intervention_expense_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_intervention_finance" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "priority_task_id" "uuid" NOT NULL,
    "worker_id" "uuid",
    "closed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "total_amount" numeric(14,2) DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_intervention_finance_total_amount_check" CHECK (("total_amount" >= (0)::numeric))
);


ALTER TABLE "public"."evo_intervention_finance" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_intervention_finance_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "intervention_finance_id" "uuid" NOT NULL,
    "position_id" "uuid" NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "unit" "text" NOT NULL,
    "unit_price" numeric(14,4) NOT NULL,
    "line_total" numeric(14,2) GENERATED ALWAYS AS ("round"(("quantity" * "unit_price"), 2)) STORED,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_intervention_finance_items_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_intervention_finance_items_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."evo_intervention_finance_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_interventions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "customer_name" "text" NOT NULL,
    "location" "text" NOT NULL,
    "reference" "text" NOT NULL,
    "phone" "text",
    "problem" "text" NOT NULL,
    "work_done" "text",
    "expenses" numeric(12,2),
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "claimed_by" "uuid",
    "claimed_at" timestamp with time zone,
    "closed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "closed_at" timestamp with time zone,
    CONSTRAINT "evo_interventions_close_fields" CHECK (((("status" = 'open'::"text") AND ("closed_at" IS NULL)) OR (("status" = 'closed'::"text") AND ("closed_at" IS NOT NULL) AND ("work_done" IS NOT NULL)))),
    CONSTRAINT "evo_interventions_expenses_nonnegative" CHECK ((("expenses" IS NULL) OR ("expenses" >= (0)::numeric))),
    CONSTRAINT "evo_interventions_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'closed'::"text"])))
);


ALTER TABLE "public"."evo_interventions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_material_movements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "material_id" "uuid" NOT NULL,
    "project_id" "uuid",
    "movement_type" "text" NOT NULL,
    "quantity" numeric(14,3) NOT NULL,
    "unit" "text" NOT NULL,
    "note" "text" DEFAULT ''::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "unit_price" numeric(14,4) DEFAULT 0 NOT NULL,
    "worker_id" "uuid",
    CONSTRAINT "evo_material_movements_movement_type_check" CHECK (("movement_type" = ANY (ARRAY['in'::"text", 'out'::"text", 'return'::"text"]))),
    CONSTRAINT "evo_material_movements_note_check" CHECK (("char_length"("note") <= 1000)),
    CONSTRAINT "evo_material_movements_quantity_check" CHECK (("quantity" > (0)::numeric)),
    CONSTRAINT "evo_material_movements_unit_check" CHECK ((("char_length"("btrim"("unit")) >= 1) AND ("char_length"("btrim"("unit")) <= 30))),
    CONSTRAINT "evo_material_movements_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."evo_material_movements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_materials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" DEFAULT 'Tjetër'::"text" NOT NULL,
    "sku" "text",
    "unit" "text" DEFAULT 'copë'::"text" NOT NULL,
    "min_stock" numeric(14,3) DEFAULT 0 NOT NULL,
    "current_stock" numeric(14,3) DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "unit_price" numeric(14,4) DEFAULT 0 NOT NULL,
    CONSTRAINT "evo_materials_category_check" CHECK ((("char_length"("btrim"("category")) >= 2) AND ("char_length"("btrim"("category")) <= 80))),
    CONSTRAINT "evo_materials_current_stock_check" CHECK (("current_stock" >= (0)::numeric)),
    CONSTRAINT "evo_materials_min_stock_check" CHECK (("min_stock" >= (0)::numeric)),
    CONSTRAINT "evo_materials_name_check" CHECK ((("char_length"("btrim"("name")) >= 2) AND ("char_length"("btrim"("name")) <= 160))),
    CONSTRAINT "evo_materials_unit_check" CHECK ((("char_length"("btrim"("unit")) >= 1) AND ("char_length"("btrim"("unit")) <= 30))),
    CONSTRAINT "evo_materials_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."evo_materials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_operating_expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "expense_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "description" "text" NOT NULL,
    "amount" numeric(14,2) NOT NULL,
    "category" "text",
    "notes" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_operating_expenses_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "evo_operating_expenses_description_check" CHECK ((("length"(TRIM(BOTH FROM "description")) >= 2) AND ("length"(TRIM(BOTH FROM "description")) <= 500)))
);


ALTER TABLE "public"."evo_operating_expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_priority_task_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "task_id" "uuid" NOT NULL,
    "actor_id" "uuid" NOT NULL,
    "worker_id" "uuid",
    "event_type" "text" NOT NULL,
    "previous_status" "text",
    "note" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_priority_task_events_event_type_check" CHECK ((("char_length"("event_type") >= 2) AND ("char_length"("event_type") <= 60))),
    CONSTRAINT "evo_priority_task_events_note_check" CHECK (("char_length"("note") <= 2000))
);


ALTER TABLE "public"."evo_priority_task_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_priority_task_updates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "task_id" "uuid" NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'new'::"text" NOT NULL,
    "accepted_at" timestamp with time zone,
    "started_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completion_comment" "text" DEFAULT ''::"text" NOT NULL,
    "blocker_reason" "text" DEFAULT ''::"text" NOT NULL,
    "rejection_reason" "text" DEFAULT ''::"text" NOT NULL,
    CONSTRAINT "evo_priority_task_updates_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'accepted'::"text", 'in_progress'::"text", 'blocked'::"text", 'pending_verification'::"text", 'completed'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."evo_priority_task_updates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_priority_tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "location" "text" DEFAULT ''::"text" NOT NULL,
    "due_date" "date" DEFAULT ("timezone"('Europe/Belgrade'::"text", "now"()))::"date" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "claimed_by" "uuid",
    "claimed_at" timestamp with time zone,
    "priority" "text" DEFAULT 'normal'::"text" NOT NULL,
    "category" "text" DEFAULT 'network'::"text" NOT NULL,
    "due_at" timestamp with time zone,
    "closed_at" timestamp with time zone,
    "closed_by" "uuid",
    "verified_at" timestamp with time zone,
    "verified_by" "uuid",
    "resolution_note" "text" DEFAULT ''::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "project_id" "uuid",
    "client_name" "text",
    CONSTRAINT "evo_priority_tasks_category_check" CHECK (("category" = ANY (ARRAY['network'::"text", 'fiber'::"text", 'equipment'::"text", 'client'::"text", 'other'::"text"]))),
    CONSTRAINT "evo_priority_tasks_client_name_length" CHECK ((("client_name" IS NULL) OR ("char_length"("client_name") <= 200))),
    CONSTRAINT "evo_priority_tasks_description_check" CHECK (("char_length"("description") <= 4000)),
    CONSTRAINT "evo_priority_tasks_location_check" CHECK (("char_length"("location") <= 300)),
    CONSTRAINT "evo_priority_tasks_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'normal'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "evo_priority_tasks_title_check" CHECK ((("char_length"("btrim"("title")) >= 2) AND ("char_length"("btrim"("title")) <= 160)))
);


ALTER TABLE "public"."evo_priority_tasks" OWNER TO "postgres";


COMMENT ON COLUMN "public"."evo_priority_tasks"."project_id" IS 'Project assigned by the director; used to include completed intervention reports in project closeout.';



CREATE TABLE IF NOT EXISTS "public"."evo_project_closeout_mappings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "source_key" "text" NOT NULL,
    "contract_item_id" "uuid",
    "is_extra" boolean DEFAULT false NOT NULL,
    "updated_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."evo_project_closeout_mappings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_project_finance" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "contract_gross" numeric(14,2) DEFAULT 0 NOT NULL,
    "deduction_1_18" numeric(14,2) GENERATED ALWAYS AS ("round"(("contract_gross" * 0.0118), 2)) STORED,
    "agreement_20" numeric(14,2) GENERATED ALWAYS AS ("round"(("contract_gross" * 0.20), 2)) STORED,
    "net_amount" numeric(14,2) GENERATED ALWAYS AS ("round"((("contract_gross" - ("contract_gross" * 0.0118)) - ("contract_gross" * 0.20)), 2)) STORED,
    "notes" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_project_finance_contract_gross_check" CHECK (("contract_gross" >= (0)::numeric))
);


ALTER TABLE "public"."evo_project_finance" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."evo_project_number_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."evo_project_number_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_project_payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_finance_id" "uuid" NOT NULL,
    "amount" numeric(14,2) NOT NULL,
    "paid_on" "date" DEFAULT CURRENT_DATE NOT NULL,
    "reference" "text",
    "notes" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_project_payments_amount_check" CHECK (("amount" > (0)::numeric))
);


ALTER TABLE "public"."evo_project_payments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_project_text_report_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "report_id" "uuid" NOT NULL,
    "line_no" integer NOT NULL,
    "source_text" "text" NOT NULL,
    "item_name" "text",
    "quantity" numeric(18,3),
    "unit" "text",
    "dimensions" "text",
    "item_type" "text" DEFAULT 'unknown'::"text" NOT NULL,
    "matched_position_id" "uuid",
    "match_status" "text" DEFAULT 'needs_review'::"text" NOT NULL,
    "approved_unit_price" numeric(18,4),
    "approved_total" numeric(18,2),
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_project_text_report_items_item_type_check" CHECK (("item_type" = ANY (ARRAY['work'::"text", 'material'::"text", 'unknown'::"text"]))),
    CONSTRAINT "evo_project_text_report_items_match_status_check" CHECK (("match_status" = ANY (ARRAY['matched'::"text", 'needs_review'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."evo_project_text_report_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_project_text_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "worker_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "work_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "location" "text",
    "description" "text" NOT NULL,
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "review_note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_project_text_reports_description_check" CHECK ((("length"("btrim"("description")) >= 5) AND ("length"("btrim"("description")) <= 10000))),
    CONSTRAINT "evo_project_text_reports_status_check" CHECK (("status" = ANY (ARRAY['submitted'::"text", 'reviewed'::"text", 'approved'::"text", 'returned'::"text"])))
);


ALTER TABLE "public"."evo_project_text_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_teams" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."evo_teams" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_worker_gpon_report_items" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "i"."id",
    "i"."report_id",
    "i"."position_id",
    "i"."position_code",
    "i"."position_name",
    "i"."category",
    "i"."unit",
    "i"."quantity",
    "i"."approved_quantity",
    "i"."note",
    "i"."created_at",
    "i"."offered_quantity",
    "i"."source_report_item_id"
   FROM ("public"."evo_gpon_report_items" "i"
     JOIN "public"."evo_gpon_reports" "r" ON (("r"."id" = "i"."report_id")))
  WHERE ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid"));


ALTER VIEW "public"."evo_worker_gpon_report_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."evo_worker_payroll" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "worker_id" "uuid" NOT NULL,
    "payroll_month" "date" NOT NULL,
    "base_amount" numeric(14,2) DEFAULT 0 NOT NULL,
    "additions" numeric(14,2) DEFAULT 0 NOT NULL,
    "deductions" numeric(14,2) DEFAULT 0 NOT NULL,
    "total_amount" numeric(14,2) GENERATED ALWAYS AS ("round"((("base_amount" + "additions") - "deductions"), 2)) STORED,
    "paid_amount" numeric(14,2) DEFAULT 0 NOT NULL,
    "paid_on" "date",
    "notes" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "evo_worker_payroll_additions_check" CHECK (("additions" >= (0)::numeric)),
    CONSTRAINT "evo_worker_payroll_base_amount_check" CHECK (("base_amount" >= (0)::numeric)),
    CONSTRAINT "evo_worker_payroll_check" CHECK (("paid_amount" <= (("base_amount" + "additions") - "deductions"))),
    CONSTRAINT "evo_worker_payroll_deductions_check" CHECK (("deductions" >= (0)::numeric)),
    CONSTRAINT "evo_worker_payroll_paid_amount_check" CHECK (("paid_amount" >= (0)::numeric))
);


ALTER TABLE "public"."evo_worker_payroll" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_worker_project_work_entries" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "project_id",
    "project_position_id",
    "worker_id",
    "work_date",
    "quantity",
    "location",
    "note",
    "created_at",
    "source_report_item_id"
   FROM "public"."project_work_entries" "e"
  WHERE (("worker_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."profiles" "p"
          WHERE (("p"."id" = "auth"."uid"()) AND ("p"."role" = 'worker'::"text") AND ("p"."is_active" = true)))));


ALTER VIEW "public"."evo_worker_project_work_entries" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."evo_worker_work_reports" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "worker_id",
    "project_id",
    "report_date",
    "description",
    "status",
    "review_note",
    "created_at",
    "client_submission_id",
    "source_intervention_task_id"
   FROM "public"."work_reports" "r"
  WHERE (("worker_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
           FROM "public"."profiles" "p"
          WHERE (("p"."id" = "auth"."uid"()) AND ("p"."role" = 'worker'::"text") AND ("p"."is_active" = true)))));


ALTER VIEW "public"."evo_worker_work_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."lot4_ferizaj_catalog" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" NOT NULL,
    "unit" "text",
    "quantity" numeric,
    "price_with_vat" numeric,
    "source_file" "text" DEFAULT 'Pershkrimi i Cmimit_Pjesa-LOT 4- Ferizaj.xlsx'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sort_order" integer
);


ALTER TABLE "public"."lot4_ferizaj_catalog" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."positions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "category" "text",
    "unit" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."positions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."project_position_prices" (
    "project_position_id" "uuid" NOT NULL,
    "unit_price" numeric(14,4) DEFAULT 0 NOT NULL,
    "price_basis" "text" DEFAULT 'with_vat'::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "project_position_prices_price_basis_check" CHECK (("price_basis" = ANY (ARRAY['with_vat'::"text", 'without_vat'::"text"]))),
    CONSTRAINT "project_position_prices_unit_price_check" CHECK (("unit_price" >= (0)::numeric))
);


ALTER TABLE "public"."project_position_prices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."project_positions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "source_catalog_id" "uuid",
    "code" "text",
    "name" "text" NOT NULL,
    "category" "text",
    "unit" "text" DEFAULT 'cope'::"text" NOT NULL,
    "planned_quantity" numeric(14,3),
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "contract_item_id" "uuid",
    "qualification_position_id" "uuid"
);


ALTER TABLE "public"."project_positions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."projects" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "location" "text",
    "client_name" "text",
    "description" "text",
    "status" "text" DEFAULT 'active'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "project_number" bigint DEFAULT "nextval"('"public"."evo_project_number_seq"'::"regclass"),
    "opened_at" timestamp with time zone,
    "closed_at" timestamp with time zone,
    "contract_id" "uuid",
    CONSTRAINT "projects_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'paused'::"text", 'completed'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."projects" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_reminder_deliveries" (
    "reminder_date" "date" NOT NULL,
    "subscription_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."push_reminder_deliveries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_reminder_runs" (
    "reminder_date" "date" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."push_reminder_runs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "endpoint" "text" NOT NULL,
    "subscription" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."push_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."work_position_prices" (
    "position_id" "uuid" NOT NULL,
    "price" numeric NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "work_position_prices_price_check" CHECK (("price" >= (0)::numeric))
);


ALTER TABLE "public"."work_position_prices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."work_positions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "category" "text",
    "unit" "text" DEFAULT 'cope'::"text",
    "description" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "code" "text",
    "source_catalog_id" "uuid",
    "qualification_position_id" "uuid"
);


ALTER TABLE "public"."work_positions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."work_reports_archive" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "period_label" "text" NOT NULL,
    "report_count" integer DEFAULT 0 NOT NULL,
    "item_count" integer DEFAULT 0 NOT NULL,
    "archived_by" "uuid" NOT NULL,
    "archived_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "archive_data" "jsonb" NOT NULL
);


ALTER TABLE "public"."work_reports_archive" OWNER TO "postgres";


ALTER TABLE ONLY "public"."evo_billing_entries"
    ADD CONSTRAINT "evo_billing_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_billing_entries"
    ADD CONSTRAINT "evo_billing_entries_source_module_source_record_id_source_l_key" UNIQUE ("source_module", "source_record_id", "source_line_key");



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_catalog_contract_uq" UNIQUE ("catalog_item_id", "contract_id");



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_contract_item_uq" UNIQUE ("contract_id", "contract_item_id");



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_change_audit"
    ADD CONSTRAINT "evo_change_audit_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_contract_default_history"
    ADD CONSTRAINT "evo_contract_default_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_contract_items"
    ADD CONSTRAINT "evo_contract_items_contract_id_item_code_key" UNIQUE ("contract_id", "item_code");



ALTER TABLE ONLY "public"."evo_contract_items"
    ADD CONSTRAINT "evo_contract_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_contract_settings"
    ADD CONSTRAINT "evo_contract_settings_pkey" PRIMARY KEY ("singleton");



ALTER TABLE ONLY "public"."evo_contracts"
    ADD CONSTRAINT "evo_contracts_contract_code_key" UNIQUE ("contract_code");



ALTER TABLE ONLY "public"."evo_contracts"
    ADD CONSTRAINT "evo_contracts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_daily_report_opens"
    ADD CONSTRAINT "evo_daily_report_opens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_daily_report_opens"
    ADD CONSTRAINT "evo_daily_report_opens_report_id_worker_id_key" UNIQUE ("report_id", "worker_id");



ALTER TABLE ONLY "public"."evo_director_daily_report_status"
    ADD CONSTRAINT "evo_director_daily_report_status_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_director_daily_report_status"
    ADD CONSTRAINT "evo_director_daily_report_status_report_id_worker_id_key" UNIQUE ("report_id", "worker_id");



ALTER TABLE ONLY "public"."evo_director_daily_reports"
    ADD CONSTRAINT "evo_director_daily_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_expansion_records"
    ADD CONSTRAINT "evo_gpon_expansion_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_expansion_records"
    ADD CONSTRAINT "evo_gpon_expansion_records_source_unique" UNIQUE ("project_id", "source_ref");



ALTER TABLE ONLY "public"."evo_gpon_finalization_items"
    ADD CONSTRAINT "evo_gpon_finalization_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_finalizations"
    ADD CONSTRAINT "evo_gpon_finalizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_finalizations"
    ADD CONSTRAINT "evo_gpon_finalizations_project_id_key" UNIQUE ("project_id");



ALTER TABLE ONLY "public"."evo_gpon_report_events"
    ADD CONSTRAINT "evo_gpon_report_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_report_items"
    ADD CONSTRAINT "evo_gpon_report_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_gpon_reports"
    ADD CONSTRAINT "evo_gpon_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_installation_batches"
    ADD CONSTRAINT "evo_installation_batches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_installation_entries"
    ADD CONSTRAINT "evo_installation_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_installation_events"
    ADD CONSTRAINT "evo_installation_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_installations"
    ADD CONSTRAINT "evo_installations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_events"
    ADD CONSTRAINT "evo_intervention_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_expense_report_items"
    ADD CONSTRAINT "evo_intervention_expense_report_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_expense_report_items"
    ADD CONSTRAINT "evo_intervention_expense_report_items_report_id_position_id_key" UNIQUE ("report_id", "position_id");



ALTER TABLE ONLY "public"."evo_intervention_expense_reports"
    ADD CONSTRAINT "evo_intervention_expense_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_expense_reports"
    ADD CONSTRAINT "evo_intervention_expense_reports_priority_task_id_key" UNIQUE ("priority_task_id");



ALTER TABLE ONLY "public"."evo_intervention_finance_items"
    ADD CONSTRAINT "evo_intervention_finance_item_intervention_finance_id_posit_key" UNIQUE ("intervention_finance_id", "position_id");



ALTER TABLE ONLY "public"."evo_intervention_finance_items"
    ADD CONSTRAINT "evo_intervention_finance_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_finance"
    ADD CONSTRAINT "evo_intervention_finance_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_intervention_finance"
    ADD CONSTRAINT "evo_intervention_finance_priority_task_id_key" UNIQUE ("priority_task_id");



ALTER TABLE ONLY "public"."evo_interventions"
    ADD CONSTRAINT "evo_interventions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_material_movements"
    ADD CONSTRAINT "evo_material_movements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_materials"
    ADD CONSTRAINT "evo_materials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_operating_expenses"
    ADD CONSTRAINT "evo_operating_expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_priority_task_events"
    ADD CONSTRAINT "evo_priority_task_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_priority_task_updates"
    ADD CONSTRAINT "evo_priority_task_updates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_priority_task_updates"
    ADD CONSTRAINT "evo_priority_task_updates_task_id_worker_id_key" UNIQUE ("task_id", "worker_id");



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_project_closeout_mappings"
    ADD CONSTRAINT "evo_project_closeout_mappings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_project_closeout_mappings"
    ADD CONSTRAINT "evo_project_closeout_mappings_project_id_source_key_key" UNIQUE ("project_id", "source_key");



ALTER TABLE ONLY "public"."evo_project_finance"
    ADD CONSTRAINT "evo_project_finance_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_project_finance"
    ADD CONSTRAINT "evo_project_finance_project_id_key" UNIQUE ("project_id");



ALTER TABLE ONLY "public"."evo_project_payments"
    ADD CONSTRAINT "evo_project_payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_project_text_report_items"
    ADD CONSTRAINT "evo_project_text_report_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_project_text_report_items"
    ADD CONSTRAINT "evo_project_text_report_items_report_id_line_no_key" UNIQUE ("report_id", "line_no");



ALTER TABLE ONLY "public"."evo_project_text_reports"
    ADD CONSTRAINT "evo_project_text_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_teams"
    ADD CONSTRAINT "evo_teams_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."evo_teams"
    ADD CONSTRAINT "evo_teams_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_worker_payroll"
    ADD CONSTRAINT "evo_worker_payroll_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."evo_worker_payroll"
    ADD CONSTRAINT "evo_worker_payroll_worker_id_payroll_month_key" UNIQUE ("worker_id", "payroll_month");



ALTER TABLE ONLY "public"."lot4_ferizaj_catalog"
    ADD CONSTRAINT "lot4_ferizaj_catalog_category_code_unique" UNIQUE ("category", "code");



ALTER TABLE ONLY "public"."lot4_ferizaj_catalog"
    ADD CONSTRAINT "lot4_ferizaj_catalog_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."positions"
    ADD CONSTRAINT "positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."project_position_prices"
    ADD CONSTRAINT "project_position_prices_pkey" PRIMARY KEY ("project_position_id");



ALTER TABLE ONLY "public"."project_positions"
    ADD CONSTRAINT "project_positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."project_work_entries"
    ADD CONSTRAINT "project_work_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."projects"
    ADD CONSTRAINT "projects_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_reminder_deliveries"
    ADD CONSTRAINT "push_reminder_deliveries_pkey" PRIMARY KEY ("reminder_date", "subscription_id");



ALTER TABLE ONLY "public"."push_reminder_runs"
    ADD CONSTRAINT "push_reminder_runs_pkey" PRIMARY KEY ("reminder_date");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_endpoint_key" UNIQUE ("endpoint");



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."work_position_prices"
    ADD CONSTRAINT "work_position_prices_pkey" PRIMARY KEY ("position_id");



ALTER TABLE ONLY "public"."work_positions"
    ADD CONSTRAINT "work_positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."work_report_items"
    ADD CONSTRAINT "work_report_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."work_reports_archive"
    ADD CONSTRAINT "work_reports_archive_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_pkey" PRIMARY KEY ("id");



CREATE INDEX "evo_billing_entries_contract_item_idx" ON "public"."evo_billing_entries" USING "btree" ("contract_item_id");



CREATE INDEX "evo_billing_entries_project_posted_idx" ON "public"."evo_billing_entries" USING "btree" ("project_id", "posted_at" DESC) WHERE ("billing_status" = 'posted'::"text");



CREATE INDEX "evo_catalog_contract_mappings_contract_item_idx" ON "public"."evo_catalog_contract_mappings" USING "btree" ("contract_item_id");



CREATE INDEX "evo_change_audit_changed_at_idx" ON "public"."evo_change_audit" USING "btree" ("changed_at" DESC);



CREATE INDEX "evo_change_audit_table_record_time_idx" ON "public"."evo_change_audit" USING "btree" ("table_name", "record_id", "changed_at" DESC);



CREATE INDEX "evo_contract_default_history_changed_by_idx" ON "public"."evo_contract_default_history" USING "btree" ("changed_by");



CREATE INDEX "evo_contract_default_history_new_contract_idx" ON "public"."evo_contract_default_history" USING "btree" ("new_contract_id");



CREATE INDEX "evo_contract_default_history_old_contract_idx" ON "public"."evo_contract_default_history" USING "btree" ("old_contract_id");



CREATE INDEX "evo_contract_items_contract_idx" ON "public"."evo_contract_items" USING "btree" ("contract_id", "item_code");



CREATE INDEX "evo_contract_settings_default_contract_idx" ON "public"."evo_contract_settings" USING "btree" ("default_contract_id");



CREATE INDEX "evo_contract_settings_updated_by_idx" ON "public"."evo_contract_settings" USING "btree" ("updated_by");



CREATE INDEX "evo_daily_report_opens_report_idx" ON "public"."evo_daily_report_opens" USING "btree" ("report_id", "opened_at" DESC);



CREATE INDEX "evo_director_daily_report_status_worker_idx" ON "public"."evo_director_daily_report_status" USING "btree" ("worker_id", "status");



CREATE INDEX "evo_director_daily_reports_claimed_by_idx" ON "public"."evo_director_daily_reports" USING "btree" ("claimed_by");



CREATE INDEX "evo_gpon_expansion_records_category_idx" ON "public"."evo_gpon_expansion_records" USING "btree" ("project_id", "category", "work_date" DESC);



CREATE INDEX "evo_gpon_expansion_records_created_by_idx" ON "public"."evo_gpon_expansion_records" USING "btree" ("created_by");



CREATE INDEX "evo_gpon_expansion_records_project_date_idx" ON "public"."evo_gpon_expansion_records" USING "btree" ("project_id", "work_date" DESC);



CREATE INDEX "evo_gpon_finalization_items_idx" ON "public"."evo_gpon_finalization_items" USING "btree" ("finalization_id", "position_name");



CREATE INDEX "evo_gpon_finalizations_finalized_by_idx" ON "public"."evo_gpon_finalizations" USING "btree" ("finalized_by");



CREATE INDEX "evo_gpon_report_events_actor_id_idx" ON "public"."evo_gpon_report_events" USING "btree" ("actor_id");



CREATE INDEX "evo_gpon_report_events_report_idx" ON "public"."evo_gpon_report_events" USING "btree" ("report_id", "created_at");



CREATE INDEX "evo_gpon_report_items_contract_item_idx" ON "public"."evo_gpon_report_items" USING "btree" ("contract_item_id");



CREATE INDEX "evo_gpon_report_items_position_id_idx" ON "public"."evo_gpon_report_items" USING "btree" ("position_id");



CREATE INDEX "evo_gpon_report_items_report_idx" ON "public"."evo_gpon_report_items" USING "btree" ("report_id");



CREATE UNIQUE INDEX "evo_gpon_report_items_source_item_id_uidx" ON "public"."evo_gpon_report_items" USING "btree" ("source_report_item_id") WHERE ("source_report_item_id" IS NOT NULL);



CREATE INDEX "evo_gpon_reports_project_date_idx" ON "public"."evo_gpon_reports" USING "btree" ("project_id", "report_date" DESC);



CREATE INDEX "evo_gpon_reports_reviewed_by_idx" ON "public"."evo_gpon_reports" USING "btree" ("reviewed_by");



CREATE UNIQUE INDEX "evo_gpon_reports_source_report_id_uidx" ON "public"."evo_gpon_reports" USING "btree" ("source_report_id") WHERE ("source_report_id" IS NOT NULL);



CREATE INDEX "evo_gpon_reports_status_idx" ON "public"."evo_gpon_reports" USING "btree" ("project_id", "status", "submitted_at" DESC);



CREATE INDEX "evo_gpon_reports_submitted_by_idx" ON "public"."evo_gpon_reports" USING "btree" ("submitted_by");



CREATE INDEX "evo_installation_batches_created_by_idx" ON "public"."evo_installation_batches" USING "btree" ("created_by");



CREATE INDEX "evo_installation_batches_project_id_idx" ON "public"."evo_installation_batches" USING "btree" ("project_id");



CREATE INDEX "evo_installation_entries_created_by_idx" ON "public"."evo_installation_entries" USING "btree" ("created_by");



CREATE INDEX "evo_installation_entries_installation_idx" ON "public"."evo_installation_entries" USING "btree" ("installation_id", "created_at");



CREATE INDEX "evo_installation_events_actor_id_idx" ON "public"."evo_installation_events" USING "btree" ("actor_id");



CREATE INDEX "evo_installation_events_installation_idx" ON "public"."evo_installation_events" USING "btree" ("installation_id", "created_at" DESC);



CREATE INDEX "evo_installations_available_idx" ON "public"."evo_installations" USING "btree" ("status", "published_at" DESC) WHERE ("status" = 'available'::"text");



CREATE INDEX "evo_installations_batch_idx" ON "public"."evo_installations" USING "btree" ("batch_id", "created_at" DESC);



CREATE INDEX "evo_installations_claimed_idx" ON "public"."evo_installations" USING "btree" ("claimed_by", "status", "updated_at" DESC);



CREATE INDEX "evo_installations_created_by_idx" ON "public"."evo_installations" USING "btree" ("created_by");



CREATE UNIQUE INDEX "evo_installations_identity_key_uidx" ON "public"."evo_installations" USING "btree" ("identity_key");



CREATE INDEX "evo_intervention_events_actor_id_idx" ON "public"."evo_intervention_events" USING "btree" ("actor_id");



CREATE INDEX "evo_intervention_events_ticket_created_idx" ON "public"."evo_intervention_events" USING "btree" ("ticket_id", "created_at" DESC);



CREATE INDEX "evo_intervention_expense_report_items_position_idx" ON "public"."evo_intervention_expense_report_items" USING "btree" ("position_id");



CREATE INDEX "evo_intervention_expense_report_items_report_idx" ON "public"."evo_intervention_expense_report_items" USING "btree" ("report_id");



CREATE INDEX "evo_intervention_expense_reports_reviewed_by_idx" ON "public"."evo_intervention_expense_reports" USING "btree" ("reviewed_by");



CREATE INDEX "evo_intervention_expense_reports_worker_idx" ON "public"."evo_intervention_expense_reports" USING "btree" ("worker_id", "submitted_at" DESC);



CREATE INDEX "evo_intervention_finance_items_position_id_idx" ON "public"."evo_intervention_finance_items" USING "btree" ("position_id");



CREATE INDEX "evo_intervention_finance_worker_id_idx" ON "public"."evo_intervention_finance" USING "btree" ("worker_id");



CREATE INDEX "evo_interventions_claimed_by_idx" ON "public"."evo_interventions" USING "btree" ("claimed_by");



CREATE INDEX "evo_interventions_closed_by_idx" ON "public"."evo_interventions" USING "btree" ("closed_by");



CREATE INDEX "evo_interventions_created_by_idx" ON "public"."evo_interventions" USING "btree" ("created_by");



CREATE INDEX "evo_interventions_customer_idx" ON "public"."evo_interventions" USING "btree" ("lower"("customer_name"));



CREATE INDEX "evo_interventions_status_created_idx" ON "public"."evo_interventions" USING "btree" ("status", "created_at" DESC);



CREATE INDEX "evo_material_movements_material_date_idx" ON "public"."evo_material_movements" USING "btree" ("material_id", "created_at" DESC);



CREATE INDEX "evo_material_movements_project_date_idx" ON "public"."evo_material_movements" USING "btree" ("project_id", "created_at" DESC);



CREATE INDEX "evo_material_movements_worker_date_idx" ON "public"."evo_material_movements" USING "btree" ("worker_id", "created_at" DESC);



CREATE INDEX "evo_materials_active_name_idx" ON "public"."evo_materials" USING "btree" ("is_active", "name");



CREATE UNIQUE INDEX "evo_materials_sku_unique" ON "public"."evo_materials" USING "btree" ("lower"("btrim"("sku"))) WHERE (NULLIF("btrim"("sku"), ''::"text") IS NOT NULL);



CREATE INDEX "evo_operating_expenses_created_by_idx" ON "public"."evo_operating_expenses" USING "btree" ("created_by");



CREATE INDEX "evo_operating_expenses_date_idx" ON "public"."evo_operating_expenses" USING "btree" ("expense_date");



CREATE INDEX "evo_priority_task_events_task_idx" ON "public"."evo_priority_task_events" USING "btree" ("task_id", "created_at" DESC);



CREATE INDEX "evo_priority_task_updates_task_idx" ON "public"."evo_priority_task_updates" USING "btree" ("task_id");



CREATE INDEX "evo_priority_task_updates_worker_idx" ON "public"."evo_priority_task_updates" USING "btree" ("worker_id", "status", "updated_at" DESC);



CREATE INDEX "evo_priority_tasks_active_due_idx" ON "public"."evo_priority_tasks" USING "btree" ("is_active", "due_date" DESC, "created_at" DESC);



CREATE INDEX "evo_priority_tasks_claimed_by_idx" ON "public"."evo_priority_tasks" USING "btree" ("claimed_by") WHERE ("claimed_by" IS NOT NULL);



CREATE INDEX "evo_priority_tasks_closed_by_idx" ON "public"."evo_priority_tasks" USING "btree" ("closed_by");



CREATE INDEX "evo_priority_tasks_created_by_idx" ON "public"."evo_priority_tasks" USING "btree" ("created_by");



CREATE INDEX "evo_priority_tasks_project_id_idx" ON "public"."evo_priority_tasks" USING "btree" ("project_id");



CREATE INDEX "evo_priority_tasks_verified_by_idx" ON "public"."evo_priority_tasks" USING "btree" ("verified_by");



CREATE INDEX "evo_project_closeout_mappings_contract_item_id_idx" ON "public"."evo_project_closeout_mappings" USING "btree" ("contract_item_id");



CREATE INDEX "evo_project_closeout_mappings_updated_by_idx" ON "public"."evo_project_closeout_mappings" USING "btree" ("updated_by");



CREATE INDEX "evo_project_finance_created_by_idx" ON "public"."evo_project_finance" USING "btree" ("created_by");



CREATE INDEX "evo_project_payments_created_by_idx" ON "public"."evo_project_payments" USING "btree" ("created_by");



CREATE INDEX "evo_project_payments_finance_date_idx" ON "public"."evo_project_payments" USING "btree" ("project_finance_id", "paid_on");



CREATE INDEX "evo_project_text_report_items_approved_by_idx" ON "public"."evo_project_text_report_items" USING "btree" ("approved_by");



CREATE INDEX "evo_project_text_report_items_matched_position_id_idx" ON "public"."evo_project_text_report_items" USING "btree" ("matched_position_id");



CREATE INDEX "evo_project_text_reports_project_date_idx" ON "public"."evo_project_text_reports" USING "btree" ("project_id", "work_date" DESC);



CREATE INDEX "evo_project_text_reports_reviewed_by_idx" ON "public"."evo_project_text_reports" USING "btree" ("reviewed_by");



CREATE INDEX "evo_project_text_reports_worker_idx" ON "public"."evo_project_text_reports" USING "btree" ("worker_id", "created_at" DESC);



CREATE INDEX "evo_worker_payroll_created_by_idx" ON "public"."evo_worker_payroll" USING "btree" ("created_by");



CREATE INDEX "evo_worker_payroll_month_idx" ON "public"."evo_worker_payroll" USING "btree" ("payroll_month", "worker_id");



CREATE INDEX "idx_evo_billing_entries_contract_id" ON "public"."evo_billing_entries" USING "btree" ("contract_id");



CREATE INDEX "idx_evo_daily_report_opens_worker_id" ON "public"."evo_daily_report_opens" USING "btree" ("worker_id");



CREATE INDEX "idx_evo_director_daily_reports_created_by" ON "public"."evo_director_daily_reports" USING "btree" ("created_by");



CREATE INDEX "idx_evo_material_movements_created_by" ON "public"."evo_material_movements" USING "btree" ("created_by");



CREATE INDEX "idx_evo_materials_created_by" ON "public"."evo_materials" USING "btree" ("created_by");



CREATE INDEX "idx_evo_priority_task_events_actor_id" ON "public"."evo_priority_task_events" USING "btree" ("actor_id");



CREATE INDEX "idx_evo_priority_task_events_worker_id" ON "public"."evo_priority_task_events" USING "btree" ("worker_id");



CREATE INDEX "idx_project_positions_contract_item_id" ON "public"."project_positions" USING "btree" ("contract_item_id");



CREATE INDEX "idx_push_subscriptions_user_id" ON "public"."push_subscriptions" USING "btree" ("user_id");



CREATE INDEX "idx_report_items_report" ON "public"."work_report_items" USING "btree" ("report_id");



CREATE INDEX "idx_reports_date" ON "public"."work_reports" USING "btree" ("report_date");



CREATE INDEX "idx_reports_project" ON "public"."work_reports" USING "btree" ("project_id");



CREATE INDEX "idx_reports_status" ON "public"."work_reports" USING "btree" ("status");



CREATE INDEX "idx_reports_worker" ON "public"."work_reports" USING "btree" ("worker_id");



CREATE INDEX "idx_work_report_items_position_id" ON "public"."work_report_items" USING "btree" ("position_id");



CREATE INDEX "idx_work_reports_reviewed_by" ON "public"."work_reports" USING "btree" ("reviewed_by");



CREATE UNIQUE INDEX "positions_category_name_unique" ON "public"."positions" USING "btree" ("lower"(TRIM(BOTH FROM COALESCE("category", ''::"text"))), "lower"(TRIM(BOTH FROM "name")));



CREATE INDEX "project_position_prices_updated_by_idx" ON "public"."project_position_prices" USING "btree" ("updated_by");



CREATE INDEX "project_positions_project_idx" ON "public"."project_positions" USING "btree" ("project_id", "sort_order", "created_at");



CREATE INDEX "project_positions_qualification_position_idx" ON "public"."project_positions" USING "btree" ("qualification_position_id");



CREATE INDEX "project_positions_source_catalog_id_idx" ON "public"."project_positions" USING "btree" ("source_catalog_id");



CREATE INDEX "project_work_entries_project_date_idx" ON "public"."project_work_entries" USING "btree" ("project_id", "work_date");



CREATE INDEX "project_work_entries_project_position_id_idx" ON "public"."project_work_entries" USING "btree" ("project_position_id");



CREATE UNIQUE INDEX "project_work_entries_source_report_item_uidx" ON "public"."project_work_entries" USING "btree" ("source_report_item_id") WHERE ("source_report_item_id" IS NOT NULL);



CREATE INDEX "project_work_entries_worker_idx" ON "public"."project_work_entries" USING "btree" ("worker_id", "work_date");



CREATE INDEX "projects_contract_id_idx" ON "public"."projects" USING "btree" ("contract_id");



CREATE UNIQUE INDEX "projects_project_number_uidx" ON "public"."projects" USING "btree" ("project_number");



CREATE INDEX "push_reminder_deliveries_subscription_id_idx" ON "public"."push_reminder_deliveries" USING "btree" ("subscription_id");



CREATE INDEX "push_reminder_deliveries_user_id_idx" ON "public"."push_reminder_deliveries" USING "btree" ("user_id");



CREATE UNIQUE INDEX "work_positions_category_name_unique" ON "public"."work_positions" USING "btree" ("lower"(TRIM(BOTH FROM COALESCE("category", ''::"text"))), "lower"(TRIM(BOTH FROM "name")));



CREATE UNIQUE INDEX "work_positions_code_unique" ON "public"."work_positions" USING "btree" ("lower"(TRIM(BOTH FROM "code"))) WHERE ("code" IS NOT NULL);



CREATE INDEX "work_positions_qualification_position_idx" ON "public"."work_positions" USING "btree" ("qualification_position_id");



CREATE UNIQUE INDEX "work_positions_source_catalog_id_uidx" ON "public"."work_positions" USING "btree" ("source_catalog_id") WHERE ("source_catalog_id" IS NOT NULL);



CREATE INDEX "work_report_items_contract_item_id_idx" ON "public"."work_report_items" USING "btree" ("contract_item_id");



CREATE UNIQUE INDEX "work_reports_client_submission_id_uidx" ON "public"."work_reports" USING "btree" ("client_submission_id") WHERE ("client_submission_id" IS NOT NULL);



CREATE UNIQUE INDEX "work_reports_source_intervention_task_uidx" ON "public"."work_reports" USING "btree" ("source_intervention_task_id") WHERE ("source_intervention_task_id" IS NOT NULL);



CREATE INDEX "work_reports_team_date_idx" ON "public"."work_reports" USING "btree" ("team_id", "report_date");



CREATE OR REPLACE TRIGGER "aaa_evo_gpon_exact_autolink" BEFORE INSERT OR UPDATE ON "public"."evo_gpon_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_autolink_gpon_line_exact"();



CREATE OR REPLACE TRIGGER "aaa_evo_work_report_contract_mapping_guard" BEFORE UPDATE OF "status" ON "public"."work_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_guard_work_report_contract_mapping"();



CREATE OR REPLACE TRIGGER "block_gpon_project_work_entries" BEFORE INSERT OR UPDATE OF "project_id" ON "public"."project_work_entries" FOR EACH ROW EXECUTE FUNCTION "public"."block_gpon_expansion_from_regular_work"();



CREATE OR REPLACE TRIGGER "block_gpon_project_work_reports" BEFORE INSERT OR UPDATE OF "project_id" ON "public"."work_reports" FOR EACH ROW EXECUTE FUNCTION "public"."block_gpon_expansion_from_regular_work"();



CREATE OR REPLACE TRIGGER "evo_gpon_finalize_report_approval" AFTER UPDATE OF "status" ON "public"."evo_gpon_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_finalize_gpon_report_approval"();



CREATE OR REPLACE TRIGGER "evo_gpon_report_line_contract_link" BEFORE INSERT OR UPDATE OF "report_id", "position_id", "unit", "contract_item_id" ON "public"."evo_gpon_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_link_report_line_to_contract"();



CREATE OR REPLACE TRIGGER "evo_guard_project_work_entry_financials" BEFORE INSERT OR UPDATE ON "public"."project_work_entries" FOR EACH ROW EXECUTE FUNCTION "public"."evo_guard_project_work_entry_financials"();



CREATE OR REPLACE TRIGGER "evo_material_movement_apply" BEFORE INSERT ON "public"."evo_material_movements" FOR EACH ROW EXECUTE FUNCTION "public"."evo_apply_material_movement"();



CREATE OR REPLACE TRIGGER "evo_prevent_project_physical_delete" BEFORE DELETE ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."evo_prevent_project_physical_delete"();



CREATE OR REPLACE TRIGGER "evo_project_closeout_guard" BEFORE UPDATE OF "status" ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."evo_project_closeout_guard"();



CREATE OR REPLACE TRIGGER "evo_project_lifecycle_fields" BEFORE INSERT OR UPDATE OF "status" ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."evo_project_lifecycle_guard"();



CREATE OR REPLACE TRIGGER "evo_project_lifecycle_work_entries" BEFORE INSERT ON "public"."project_work_entries" FOR EACH ROW EXECUTE FUNCTION "public"."evo_project_lifecycle_guard"();



CREATE OR REPLACE TRIGGER "evo_project_lifecycle_work_reports" BEFORE INSERT ON "public"."work_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_project_lifecycle_guard"();



CREATE OR REPLACE TRIGGER "evo_projects_create_finance" AFTER INSERT ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "private"."ensure_evo_project_finance"();



CREATE OR REPLACE TRIGGER "evo_projects_default_contract" BEFORE INSERT ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."evo_apply_default_contract_to_project"();



CREATE OR REPLACE TRIGGER "evo_protect_project_work_entry_finance" BEFORE INSERT OR UPDATE ON "public"."project_work_entries" FOR EACH ROW EXECUTE FUNCTION "public"."evo_protect_project_work_entry_finance"();



CREATE OR REPLACE TRIGGER "evo_work_report_contract_approval_guard" BEFORE UPDATE OF "status" ON "public"."work_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_validate_work_report_contract_pricing"();



CREATE OR REPLACE TRIGGER "evo_work_report_item_contract_link" BEFORE INSERT OR UPDATE OF "report_id", "position_id", "unit", "contract_item_id" ON "public"."work_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_link_work_report_item_to_contract"();



CREATE OR REPLACE TRIGGER "trg_block_archive_for_active_projects" BEFORE INSERT OR UPDATE OF "archive_data" ON "public"."work_reports_archive" FOR EACH ROW EXECUTE FUNCTION "public"."evo_block_archive_for_active_projects"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_billing_entries" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_gpon_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_installations" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_intervention_expense_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_intervention_finance" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_priority_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_project_finance" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_project_payments" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."evo_teams" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."project_positions" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."projects" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."work_positions" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."work_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."work_reports" FOR EACH ROW EXECUTE FUNCTION "public"."evo_capture_change_audit"();



CREATE OR REPLACE TRIGGER "trg_evo_audit_immutable" BEFORE DELETE OR UPDATE ON "public"."evo_change_audit" FOR EACH ROW EXECUTE FUNCTION "public"."evo_prevent_audit_mutation"();



CREATE OR REPLACE TRIGGER "trg_evo_match_contract_item_for_project_position" BEFORE INSERT OR UPDATE OF "name", "unit", "project_id" ON "public"."project_positions" FOR EACH ROW EXECUTE FUNCTION "public"."evo_match_contract_item_for_project_position"();



CREATE OR REPLACE TRIGGER "trg_evo_sync_gpon_qualification_position" AFTER INSERT OR UPDATE OF "report_id", "position_name", "category", "unit" ON "public"."evo_gpon_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."evo_sync_gpon_qualification_position"();



CREATE OR REPLACE TRIGGER "trg_evo_sync_installation_billing" AFTER INSERT OR UPDATE OF "status" ON "public"."evo_installations" FOR EACH ROW EXECUTE FUNCTION "public"."evo_sync_installation_billing"();



CREATE OR REPLACE TRIGGER "trg_evo_sync_project_qualification_position" BEFORE INSERT OR UPDATE OF "project_id", "name", "unit", "category", "qualification_position_id" ON "public"."project_positions" FOR EACH ROW EXECUTE FUNCTION "public"."evo_sync_project_qualification_position"();



CREATE OR REPLACE TRIGGER "trg_evo_sync_work_qualification_position" BEFORE INSERT OR UPDATE OF "name", "unit", "category", "qualification_position_id" ON "public"."work_positions" FOR EACH ROW EXECUTE FUNCTION "public"."evo_sync_work_qualification_position"();



CREATE OR REPLACE TRIGGER "trg_set_report_item_unit_price" BEFORE INSERT OR UPDATE OF "position_id" ON "public"."work_report_items" FOR EACH ROW EXECUTE FUNCTION "public"."set_report_item_unit_price"();



ALTER TABLE ONLY "public"."evo_billing_entries"
    ADD CONSTRAINT "evo_billing_entries_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "public"."evo_contracts"("id");



ALTER TABLE ONLY "public"."evo_billing_entries"
    ADD CONSTRAINT "evo_billing_entries_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id");



ALTER TABLE ONLY "public"."evo_billing_entries"
    ADD CONSTRAINT "evo_billing_entries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id");



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES "public"."lot4_ferizaj_catalog"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "public"."evo_contracts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_catalog_contract_mappings"
    ADD CONSTRAINT "evo_catalog_contract_mappings_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_contract_default_history"
    ADD CONSTRAINT "evo_contract_default_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_contract_default_history"
    ADD CONSTRAINT "evo_contract_default_history_new_contract_id_fkey" FOREIGN KEY ("new_contract_id") REFERENCES "public"."evo_contracts"("id");



ALTER TABLE ONLY "public"."evo_contract_default_history"
    ADD CONSTRAINT "evo_contract_default_history_old_contract_id_fkey" FOREIGN KEY ("old_contract_id") REFERENCES "public"."evo_contracts"("id");



ALTER TABLE ONLY "public"."evo_contract_items"
    ADD CONSTRAINT "evo_contract_items_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "public"."evo_contracts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_contract_settings"
    ADD CONSTRAINT "evo_contract_settings_default_contract_id_fkey" FOREIGN KEY ("default_contract_id") REFERENCES "public"."evo_contracts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_contract_settings"
    ADD CONSTRAINT "evo_contract_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_daily_report_opens"
    ADD CONSTRAINT "evo_daily_report_opens_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_director_daily_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_daily_report_opens"
    ADD CONSTRAINT "evo_daily_report_opens_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_director_daily_report_status"
    ADD CONSTRAINT "evo_director_daily_report_status_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_director_daily_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_director_daily_report_status"
    ADD CONSTRAINT "evo_director_daily_report_status_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_director_daily_reports"
    ADD CONSTRAINT "evo_director_daily_reports_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."evo_director_daily_reports"
    ADD CONSTRAINT "evo_director_daily_reports_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_gpon_expansion_records"
    ADD CONSTRAINT "evo_gpon_expansion_records_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_gpon_expansion_records"
    ADD CONSTRAINT "evo_gpon_expansion_records_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_finalization_items"
    ADD CONSTRAINT "evo_gpon_finalization_items_finalization_id_fkey" FOREIGN KEY ("finalization_id") REFERENCES "public"."evo_gpon_finalizations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_finalizations"
    ADD CONSTRAINT "evo_gpon_finalizations_finalized_by_fkey" FOREIGN KEY ("finalized_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_gpon_finalizations"
    ADD CONSTRAINT "evo_gpon_finalizations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_report_events"
    ADD CONSTRAINT "evo_gpon_report_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_gpon_report_events"
    ADD CONSTRAINT "evo_gpon_report_events_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_gpon_reports"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_report_items"
    ADD CONSTRAINT "evo_gpon_report_items_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_report_items"
    ADD CONSTRAINT "evo_gpon_report_items_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."project_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."evo_gpon_report_items"
    ADD CONSTRAINT "evo_gpon_report_items_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_gpon_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_gpon_reports"
    ADD CONSTRAINT "evo_gpon_reports_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_gpon_reports"
    ADD CONSTRAINT "evo_gpon_reports_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_gpon_reports"
    ADD CONSTRAINT "evo_gpon_reports_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_installation_batches"
    ADD CONSTRAINT "evo_installation_batches_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_installation_batches"
    ADD CONSTRAINT "evo_installation_batches_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_installation_entries"
    ADD CONSTRAINT "evo_installation_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_installation_entries"
    ADD CONSTRAINT "evo_installation_entries_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."evo_installations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_installation_events"
    ADD CONSTRAINT "evo_installation_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_installation_events"
    ADD CONSTRAINT "evo_installation_events_installation_id_fkey" FOREIGN KEY ("installation_id") REFERENCES "public"."evo_installations"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_installations"
    ADD CONSTRAINT "evo_installations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "public"."evo_installation_batches"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_installations"
    ADD CONSTRAINT "evo_installations_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_installations"
    ADD CONSTRAINT "evo_installations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_intervention_events"
    ADD CONSTRAINT "evo_intervention_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_intervention_events"
    ADD CONSTRAINT "evo_intervention_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."evo_interventions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_expense_report_items"
    ADD CONSTRAINT "evo_intervention_expense_report_items_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."work_positions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_expense_report_items"
    ADD CONSTRAINT "evo_intervention_expense_report_items_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_intervention_expense_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_intervention_expense_reports"
    ADD CONSTRAINT "evo_intervention_expense_reports_priority_task_id_fkey" FOREIGN KEY ("priority_task_id") REFERENCES "public"."evo_priority_tasks"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_expense_reports"
    ADD CONSTRAINT "evo_intervention_expense_reports_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_intervention_expense_reports"
    ADD CONSTRAINT "evo_intervention_expense_reports_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_finance_items"
    ADD CONSTRAINT "evo_intervention_finance_items_intervention_finance_id_fkey" FOREIGN KEY ("intervention_finance_id") REFERENCES "public"."evo_intervention_finance"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_intervention_finance_items"
    ADD CONSTRAINT "evo_intervention_finance_items_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."work_positions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_finance"
    ADD CONSTRAINT "evo_intervention_finance_priority_task_id_fkey" FOREIGN KEY ("priority_task_id") REFERENCES "public"."evo_priority_tasks"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_intervention_finance"
    ADD CONSTRAINT "evo_intervention_finance_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_interventions"
    ADD CONSTRAINT "evo_interventions_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_interventions"
    ADD CONSTRAINT "evo_interventions_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_interventions"
    ADD CONSTRAINT "evo_interventions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_material_movements"
    ADD CONSTRAINT "evo_material_movements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_material_movements"
    ADD CONSTRAINT "evo_material_movements_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "public"."evo_materials"("id");



ALTER TABLE ONLY "public"."evo_material_movements"
    ADD CONSTRAINT "evo_material_movements_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id");



ALTER TABLE ONLY "public"."evo_material_movements"
    ADD CONSTRAINT "evo_material_movements_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_materials"
    ADD CONSTRAINT "evo_materials_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_operating_expenses"
    ADD CONSTRAINT "evo_operating_expenses_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_priority_task_events"
    ADD CONSTRAINT "evo_priority_task_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_task_events"
    ADD CONSTRAINT "evo_priority_task_events_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."evo_priority_tasks"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_priority_task_events"
    ADD CONSTRAINT "evo_priority_task_events_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_task_updates"
    ADD CONSTRAINT "evo_priority_task_updates_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."evo_priority_tasks"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_priority_task_updates"
    ADD CONSTRAINT "evo_priority_task_updates_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_claimed_by_fkey" FOREIGN KEY ("claimed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."evo_priority_tasks"
    ADD CONSTRAINT "evo_priority_tasks_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."evo_project_closeout_mappings"
    ADD CONSTRAINT "evo_project_closeout_mappings_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."evo_project_closeout_mappings"
    ADD CONSTRAINT "evo_project_closeout_mappings_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_project_closeout_mappings"
    ADD CONSTRAINT "evo_project_closeout_mappings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."evo_project_finance"
    ADD CONSTRAINT "evo_project_finance_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_project_finance"
    ADD CONSTRAINT "evo_project_finance_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_project_payments"
    ADD CONSTRAINT "evo_project_payments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_project_payments"
    ADD CONSTRAINT "evo_project_payments_project_finance_id_fkey" FOREIGN KEY ("project_finance_id") REFERENCES "public"."evo_project_finance"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_project_text_report_items"
    ADD CONSTRAINT "evo_project_text_report_items_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_project_text_report_items"
    ADD CONSTRAINT "evo_project_text_report_items_matched_position_id_fkey" FOREIGN KEY ("matched_position_id") REFERENCES "public"."project_positions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_project_text_report_items"
    ADD CONSTRAINT "evo_project_text_report_items_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."evo_project_text_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."evo_project_text_reports"
    ADD CONSTRAINT "evo_project_text_reports_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_project_text_reports"
    ADD CONSTRAINT "evo_project_text_reports_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_project_text_reports"
    ADD CONSTRAINT "evo_project_text_reports_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."evo_worker_payroll"
    ADD CONSTRAINT "evo_worker_payroll_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."evo_worker_payroll"
    ADD CONSTRAINT "evo_worker_payroll_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_position_prices"
    ADD CONSTRAINT "project_position_prices_project_position_id_fkey" FOREIGN KEY ("project_position_id") REFERENCES "public"."project_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_position_prices"
    ADD CONSTRAINT "project_position_prices_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."project_positions"
    ADD CONSTRAINT "project_positions_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id");



ALTER TABLE ONLY "public"."project_positions"
    ADD CONSTRAINT "project_positions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_positions"
    ADD CONSTRAINT "project_positions_qualification_position_id_fkey" FOREIGN KEY ("qualification_position_id") REFERENCES "public"."positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."project_positions"
    ADD CONSTRAINT "project_positions_source_catalog_id_fkey" FOREIGN KEY ("source_catalog_id") REFERENCES "public"."lot4_ferizaj_catalog"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."project_work_entries"
    ADD CONSTRAINT "project_work_entries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_work_entries"
    ADD CONSTRAINT "project_work_entries_project_position_id_fkey" FOREIGN KEY ("project_position_id") REFERENCES "public"."project_positions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."project_work_entries"
    ADD CONSTRAINT "project_work_entries_source_report_item_id_fkey" FOREIGN KEY ("source_report_item_id") REFERENCES "public"."evo_project_text_report_items"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."project_work_entries"
    ADD CONSTRAINT "project_work_entries_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."projects"
    ADD CONSTRAINT "projects_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "public"."evo_contracts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."push_reminder_deliveries"
    ADD CONSTRAINT "push_reminder_deliveries_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_reminder_deliveries"
    ADD CONSTRAINT "push_reminder_deliveries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_subscriptions"
    ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."work_position_prices"
    ADD CONSTRAINT "work_position_prices_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."work_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."work_positions"
    ADD CONSTRAINT "work_positions_qualification_position_id_fkey" FOREIGN KEY ("qualification_position_id") REFERENCES "public"."positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."work_positions"
    ADD CONSTRAINT "work_positions_source_catalog_id_fkey" FOREIGN KEY ("source_catalog_id") REFERENCES "public"."lot4_ferizaj_catalog"("id");



ALTER TABLE ONLY "public"."work_report_items"
    ADD CONSTRAINT "work_report_items_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "public"."evo_contract_items"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."work_report_items"
    ADD CONSTRAINT "work_report_items_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."work_positions"("id");



ALTER TABLE ONLY "public"."work_report_items"
    ADD CONSTRAINT "work_report_items_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."work_reports"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id");



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_source_intervention_task_id_fkey" FOREIGN KEY ("source_intervention_task_id") REFERENCES "public"."evo_priority_tasks"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."evo_teams"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."work_reports"
    ADD CONSTRAINT "work_reports_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "public"."profiles"("id");



ALTER TABLE "public"."evo_billing_entries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_billing_entries_admin_read" ON "public"."evo_billing_entries" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_catalog_contract_mappings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_catalog_contract_mappings_admin_read" ON "public"."evo_catalog_contract_mappings" FOR SELECT TO "authenticated" USING ("public"."is_admin"());



ALTER TABLE "public"."evo_change_audit" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_change_audit_admin_read" ON "public"."evo_change_audit" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_contract_default_history" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_contract_history_admin_insert" ON "public"."evo_contract_default_history" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_contract_history_admin_read" ON "public"."evo_contract_default_history" FOR SELECT TO "authenticated" USING ("public"."is_admin"());



ALTER TABLE "public"."evo_contract_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_contract_items_admin_all" ON "public"."evo_contract_items" TO "authenticated" USING ("private"."is_admin"()) WITH CHECK ("private"."is_admin"());



ALTER TABLE "public"."evo_contract_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_contract_settings_admin_manage" ON "public"."evo_contract_settings" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_contracts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_contracts_admin_all" ON "public"."evo_contracts" TO "authenticated" USING ("private"."is_admin"()) WITH CHECK ("private"."is_admin"());



ALTER TABLE "public"."evo_daily_report_opens" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_director_daily_report_status" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_director_daily_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_gpon_expansion_records" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_expansion_records_admin_delete" ON "public"."evo_gpon_expansion_records" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_gpon_expansion_records_admin_insert" ON "public"."evo_gpon_expansion_records" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_gpon_expansion_records_admin_update" ON "public"."evo_gpon_expansion_records" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_gpon_expansion_records_authenticated_read" ON "public"."evo_gpon_expansion_records" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR ("created_by" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
   FROM "public"."evo_gpon_reports" "r"
  WHERE (("r"."project_id" = "evo_gpon_expansion_records"."project_id") AND ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid")))))));



ALTER TABLE "public"."evo_gpon_finalization_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_finalization_items_read" ON "public"."evo_gpon_finalization_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."evo_gpon_finalizations" "f"
  WHERE (("f"."id" = "evo_gpon_finalization_items"."finalization_id") AND ( SELECT "private"."is_admin"() AS "is_admin")))));



ALTER TABLE "public"."evo_gpon_finalizations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_finalizations_read" ON "public"."evo_gpon_finalizations" FOR SELECT TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_gpon_report_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_report_events_insert" ON "public"."evo_gpon_report_events" FOR INSERT TO "authenticated" WITH CHECK ((("actor_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."evo_gpon_reports" "r"
  WHERE (("r"."id" = "evo_gpon_report_events"."report_id") AND ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'submitted'::"text"))))));



CREATE POLICY "evo_gpon_report_events_read" ON "public"."evo_gpon_report_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."evo_gpon_reports" "r"
  WHERE (("r"."id" = "evo_gpon_report_events"."report_id") AND (( SELECT "private"."is_admin"() AS "is_admin") OR ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid")))))));



ALTER TABLE "public"."evo_gpon_report_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_report_items_admin_update" ON "public"."evo_gpon_report_items" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_gpon_report_items_read" ON "public"."evo_gpon_report_items" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."evo_gpon_reports" "r"
  WHERE (("r"."id" = "evo_gpon_report_items"."report_id") AND (( SELECT "private"."is_admin"() AS "is_admin") OR ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid")))))));



CREATE POLICY "evo_gpon_report_items_submit" ON "public"."evo_gpon_report_items" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."evo_gpon_reports" "r"
  WHERE (("r"."id" = "evo_gpon_report_items"."report_id") AND ("r"."submitted_by" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'submitted'::"text")))));



ALTER TABLE "public"."evo_gpon_reports" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_gpon_reports_admin_update" ON "public"."evo_gpon_reports" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_gpon_reports_read" ON "public"."evo_gpon_reports" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR ("submitted_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "evo_gpon_reports_submit" ON "public"."evo_gpon_reports" FOR INSERT TO "authenticated" WITH CHECK ((("submitted_by" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'submitted'::"text")));



ALTER TABLE "public"."evo_installation_batches" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_installation_batches_admin_read" ON "public"."evo_installation_batches" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_installation_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_installation_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_installations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_installations_admin_read" ON "public"."evo_installations" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_intervention_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_intervention_expense_report_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_intervention_expense_report_items_admin_read" ON "public"."evo_intervention_expense_report_items" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_intervention_expense_reports" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_intervention_expense_reports_admin_read" ON "public"."evo_intervention_expense_reports" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_intervention_finance" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_intervention_finance_admin_all" ON "public"."evo_intervention_finance" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_intervention_finance_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_intervention_finance_items_admin_all" ON "public"."evo_intervention_finance_items" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_interventions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_material_movements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_material_movements_admin_insert" ON "public"."evo_material_movements" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "evo_material_movements_admin_read" ON "public"."evo_material_movements" FOR SELECT TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_materials" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_materials_admin_insert" ON "public"."evo_materials" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") AND ("created_by" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "evo_materials_admin_read" ON "public"."evo_materials" FOR SELECT TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_materials_admin_update" ON "public"."evo_materials" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_operating_expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_operating_expenses_admin_all" ON "public"."evo_operating_expenses" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_priority_task_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_priority_task_updates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_priority_tasks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_priority_tasks_admin_read" ON "public"."evo_priority_tasks" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."evo_project_closeout_mappings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_project_closeout_mappings_admin_all" ON "public"."evo_project_closeout_mappings" TO "authenticated" USING ("private"."is_admin"()) WITH CHECK ("private"."is_admin"());



ALTER TABLE "public"."evo_project_finance" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_project_finance_admin_all" ON "public"."evo_project_finance" TO "authenticated" USING ("private"."is_admin"()) WITH CHECK ("private"."is_admin"());



ALTER TABLE "public"."evo_project_payments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_project_payments_admin_all" ON "public"."evo_project_payments" TO "authenticated" USING ("private"."is_admin"()) WITH CHECK ("private"."is_admin"());



ALTER TABLE "public"."evo_project_text_report_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_project_text_report_items_admin_all" ON "public"."evo_project_text_report_items" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."evo_project_text_reports" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_project_text_reports_admin_update" ON "public"."evo_project_text_reports" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "evo_project_text_reports_insert" ON "public"."evo_project_text_reports" FOR INSERT TO "authenticated" WITH CHECK ((("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'submitted'::"text") AND (EXISTS ( SELECT 1
   FROM ("public"."projects" "p"
     JOIN "public"."profiles" "pr" ON (("pr"."id" = ( SELECT "auth"."uid"() AS "uid"))))
  WHERE (("p"."id" = "evo_project_text_reports"."project_id") AND ("p"."status" = 'active'::"text") AND ("pr"."is_active" IS TRUE))))));



CREATE POLICY "evo_project_text_reports_read" ON "public"."evo_project_text_reports" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR ("worker_id" = ( SELECT "auth"."uid"() AS "uid"))));



ALTER TABLE "public"."evo_teams" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."evo_worker_payroll" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "evo_worker_payroll_admin_all" ON "public"."evo_worker_payroll" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "lot4_catalog_admin_read" ON "public"."lot4_ferizaj_catalog" FOR SELECT TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."lot4_ferizaj_catalog" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."positions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "positions_admin_delete" ON "public"."work_positions" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "positions_admin_insert" ON "public"."work_positions" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "positions_admin_update" ON "public"."work_positions" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "positions_read" ON "public"."work_positions" FOR SELECT TO "authenticated" USING ((("is_active" IS TRUE) OR ( SELECT "private"."is_admin"() AS "is_admin")));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_admin_update" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "profiles_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "private"."is_admin"() AS "is_admin")));



ALTER TABLE "public"."project_position_prices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "project_position_prices_admin_only" ON "public"."project_position_prices" TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."project_positions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "project_positions_admin_delete" ON "public"."project_positions" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "project_positions_admin_insert" ON "public"."project_positions" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "project_positions_admin_update" ON "public"."project_positions" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "project_positions_read" ON "public"."project_positions" FOR SELECT TO "authenticated" USING ((("is_active" AND (EXISTS ( SELECT 1
   FROM "public"."projects" "p"
  WHERE (("p"."id" = "project_positions"."project_id") AND ("p"."status" = 'active'::"text"))))) OR ( SELECT "private"."is_admin"() AS "is_admin")));



ALTER TABLE "public"."project_work_entries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "project_work_entries_admin_delete" ON "public"."project_work_entries" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "project_work_entries_admin_update" ON "public"."project_work_entries" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "project_work_entries_insert" ON "public"."project_work_entries" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") OR (("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM ("public"."projects" "p"
     JOIN "public"."project_positions" "pp" ON (("pp"."project_id" = "p"."id")))
  WHERE (("p"."id" = "project_work_entries"."project_id") AND ("p"."status" = 'active'::"text") AND ("pp"."id" = "project_work_entries"."project_position_id") AND ("pp"."is_active" = true)))) AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "pr"
  WHERE (("pr"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("pr"."is_active" IS TRUE)))))));



CREATE POLICY "project_work_entries_read" ON "public"."project_work_entries" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR (("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "pr"
  WHERE (("pr"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("pr"."role" = 'worker'::"text") AND ("pr"."is_active" IS TRUE)))))));



ALTER TABLE "public"."projects" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "projects_admin_delete" ON "public"."projects" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "projects_admin_insert" ON "public"."projects" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "projects_admin_update" ON "public"."projects" FOR UPDATE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "projects_read" ON "public"."projects" FOR SELECT TO "authenticated" USING ((("status" = 'active'::"text") OR ( SELECT "private"."is_admin"() AS "is_admin")));



ALTER TABLE "public"."push_reminder_deliveries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_reminder_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_subscriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "report_items_delete" ON "public"."work_report_items" FOR DELETE TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."work_reports" "r"
  WHERE (("r"."id" = "work_report_items"."report_id") AND ("r"."worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'pending'::"text"))))));



CREATE POLICY "report_items_insert" ON "public"."work_report_items" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."work_reports" "r"
  WHERE (("r"."id" = "work_report_items"."report_id") AND ("r"."worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'pending'::"text"))))));



CREATE POLICY "report_items_read" ON "public"."work_report_items" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."work_reports" "r"
  WHERE (("r"."id" = "work_report_items"."report_id") AND ("r"."worker_id" = ( SELECT "auth"."uid"() AS "uid")))))));



CREATE POLICY "report_items_update" ON "public"."work_report_items" FOR UPDATE TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."work_reports" "r"
  WHERE (("r"."id" = "work_report_items"."report_id") AND ("r"."worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'pending'::"text")))))) WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."work_reports" "r"
  WHERE (("r"."id" = "work_report_items"."report_id") AND ("r"."worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("r"."status" = 'pending'::"text"))))));



CREATE POLICY "reports_delete" ON "public"."work_reports" FOR DELETE TO "authenticated" USING (( SELECT "private"."is_admin"() AS "is_admin"));



CREATE POLICY "reports_insert" ON "public"."work_reports" FOR INSERT TO "authenticated" WITH CHECK ((("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'pending'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE (("p"."id" = ( SELECT "auth"."uid"() AS "uid")) AND ("p"."is_active" IS TRUE))))));



CREATE POLICY "reports_read" ON "public"."work_reports" FOR SELECT TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR ("worker_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "reports_update" ON "public"."work_reports" FOR UPDATE TO "authenticated" USING ((( SELECT "private"."is_admin"() AS "is_admin") OR (("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'pending'::"text")))) WITH CHECK ((( SELECT "private"."is_admin"() AS "is_admin") OR (("worker_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'pending'::"text"))));



ALTER TABLE "public"."work_position_prices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "work_position_prices_admin_read" ON "public"."work_position_prices" FOR SELECT TO "authenticated" USING ("private"."is_admin"());



ALTER TABLE "public"."work_positions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."work_report_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."work_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."work_reports_archive" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "work_reports_archive_admin_delete" ON "public"."work_reports_archive" FOR DELETE TO "authenticated" USING ("private"."is_admin"());



CREATE POLICY "work_reports_archive_admin_insert" ON "public"."work_reports_archive" FOR INSERT TO "authenticated" WITH CHECK ("private"."is_admin"());



CREATE POLICY "work_reports_archive_admin_read" ON "public"."work_reports_archive" FOR SELECT TO "authenticated" USING ("private"."is_admin"());





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "private" TO "authenticated";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON TABLE "public"."work_report_items" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("report_id") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("position_id") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("quantity") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("unit") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."work_report_items" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."work_report_items" TO "authenticated";



REVOKE ALL ON FUNCTION "private"."evo_admin_list_work_report_items"() FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."evo_admin_list_work_report_items"() TO "authenticated";



REVOKE ALL ON FUNCTION "private"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."claim_evo_priority_task"("p_task_id" "uuid", "p_worker_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_evo_priority_task"("p_task_id" "uuid", "p_worker_id" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."evo_installations" TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_admin_edit_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_customer_name" "text", "p_area" "text", "p_address" "text", "p_phone" "text", "p_modem_code" "text", "p_ott_username" "text", "p_ott_code" "text", "p_identity_key" "text", "p_external_order_no" "text", "p_service_type" "text", "p_lc" "text", "p_username" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_admin_edit_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_customer_name" "text", "p_area" "text", "p_address" "text", "p_phone" "text", "p_modem_code" "text", "p_ott_username" "text", "p_ott_code" "text", "p_identity_key" "text", "p_external_order_no" "text", "p_service_type" "text", "p_lc" "text", "p_username" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_apply_default_contract_to_project"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_apply_material_movement"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_autolink_gpon_line_exact"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_capture_change_audit"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_claim_installation"("p_installation_id" "uuid", "p_worker_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_claim_installation"("p_installation_id" "uuid", "p_worker_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_close_priority_intervention_without_expenses"("p_task_id" "uuid", "p_worker_id" "uuid", "p_comment" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_close_priority_intervention_without_expenses"("p_task_id" "uuid", "p_worker_id" "uuid", "p_comment" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_complete_intervention_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_project_id" "uuid", "p_comment" "text", "p_items" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_complete_intervention_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_project_id" "uuid", "p_comment" "text", "p_items" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_finalize_gpon_report_approval"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_guard_project_work_entry_financials"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_guard_work_report_contract_mapping"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_intervention_mutate"("p_action" "text", "p_ticket_id" "uuid", "p_actor_id" "uuid", "p_customer_name" "text", "p_location" "text", "p_reference" "text", "p_phone" "text", "p_problem" "text", "p_work_done" "text", "p_expenses" numeric, "p_worker_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_intervention_mutate"("p_action" "text", "p_ticket_id" "uuid", "p_actor_id" "uuid", "p_customer_name" "text", "p_location" "text", "p_reference" "text", "p_phone" "text", "p_problem" "text", "p_work_done" "text", "p_expenses" numeric, "p_worker_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_link_report_line_to_contract"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_link_work_report_item_to_contract"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_match_contract_item_for_project_position"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_prevent_audit_mutation"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_prevent_project_physical_delete"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_project_closeout_guard"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_project_lifecycle_guard"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_protect_project_work_entry_finance"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_publish_installation_batch"("p_batch_id" "uuid", "p_admin_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_publish_installation_batch"("p_batch_id" "uuid", "p_admin_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_release_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_release_installation"("p_installation_id" "uuid", "p_admin_id" "uuid", "p_note" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_reopen_installation"("p_installation_id" "uuid", "p_admin_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_reopen_installation"("p_installation_id" "uuid", "p_admin_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_reset_work_reports"("p_period_label" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_reset_work_reports"("p_period_label" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_review_intervention_expense_report"("p_report_id" "uuid", "p_admin_id" "uuid", "p_decision" "text", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_review_intervention_expense_report"("p_report_id" "uuid", "p_admin_id" "uuid", "p_decision" "text", "p_note" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_set_default_contract"("p_contract_id" "uuid", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_set_default_contract"("p_contract_id" "uuid", "p_note" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."evo_submit_priority_intervention_expense_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_items" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_submit_priority_intervention_expense_report"("p_task_id" "uuid", "p_worker_id" "uuid", "p_items" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_sync_gpon_qualification_position"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_sync_installation_billing"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_sync_project_qualification_position"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_sync_work_qualification_position"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."evo_update_installation_status"("p_installation_id" "uuid", "p_worker_id" "uuid", "p_status" "text", "p_comment" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."evo_update_installation_status"("p_installation_id" "uuid", "p_worker_id" "uuid", "p_status" "text", "p_comment" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."evo_validate_work_report_contract_pricing"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."release_evo_priority_task"("p_task_id" "uuid", "p_admin_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."release_evo_priority_task"("p_task_id" "uuid", "p_admin_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."set_report_item_unit_price"() FROM PUBLIC;


















GRANT ALL ON TABLE "public"."evo_gpon_report_items" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_gpon_report_items" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_admin_gpon_report_items" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_admin_gpon_report_items" TO "authenticated";



GRANT SELECT,MAINTAIN ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."project_work_entries" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."project_work_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."project_work_entries" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("project_id") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("project_position_id") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("worker_id") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("work_date") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("quantity") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("location") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("note") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT("source_report_item_id") ON TABLE "public"."project_work_entries" TO "authenticated";



GRANT SELECT,MAINTAIN ON TABLE "public"."evo_admin_project_work_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_admin_project_work_entries" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."evo_admin_work_report_items" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_admin_work_report_items" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."work_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."work_reports" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("worker_id") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("project_id") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("report_date") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("status") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("reviewed_by") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("reviewed_at") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("review_note") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("client_submission_id") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT("source_intervention_task_id") ON TABLE "public"."work_reports" TO "authenticated";



GRANT SELECT,MAINTAIN ON TABLE "public"."evo_admin_work_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_admin_work_reports" TO "service_role";



GRANT ALL ON TABLE "public"."evo_billing_entries" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_billing_entries" TO "authenticated";



GRANT MAINTAIN ON TABLE "public"."evo_catalog_contract_mappings" TO "anon";
GRANT MAINTAIN ON TABLE "public"."evo_catalog_contract_mappings" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_catalog_contract_mappings" TO "service_role";



GRANT ALL ON TABLE "public"."evo_change_audit" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_change_audit" TO "authenticated";



GRANT SELECT,USAGE ON SEQUENCE "public"."evo_change_audit_id_seq" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_contract_default_history" TO "anon";
GRANT INSERT,MAINTAIN ON TABLE "public"."evo_contract_default_history" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_contract_default_history" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_contract_items" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."evo_contract_items" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_contract_items" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_contract_settings" TO "anon";
GRANT SELECT,INSERT,MAINTAIN,UPDATE ON TABLE "public"."evo_contract_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_contract_settings" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_contracts" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."evo_contracts" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_contracts" TO "service_role";



GRANT ALL ON TABLE "public"."evo_daily_report_opens" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."evo_daily_report_opens_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."evo_director_daily_report_status" TO "service_role";



GRANT ALL ON TABLE "public"."evo_director_daily_reports" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."evo_gpon_expansion_records" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_gpon_expansion_records" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."evo_gpon_finalization_items" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_gpon_finalization_items" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."evo_gpon_finalizations" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_gpon_finalizations" TO "service_role";



GRANT SELECT,INSERT,MAINTAIN ON TABLE "public"."evo_gpon_report_events" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_gpon_report_events" TO "service_role";



GRANT SELECT,INSERT,MAINTAIN,UPDATE ON TABLE "public"."evo_gpon_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_gpon_reports" TO "service_role";



GRANT ALL ON TABLE "public"."evo_installation_batches" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_installation_batches" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_installation_entries" TO "service_role";



GRANT ALL ON TABLE "public"."evo_installation_events" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."evo_installation_events_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."evo_intervention_events" TO "service_role";



GRANT ALL ON TABLE "public"."evo_intervention_expense_report_items" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_intervention_expense_report_items" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_intervention_expense_reports" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_intervention_expense_reports" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_intervention_finance" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_intervention_finance" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_intervention_finance_items" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_intervention_finance_items" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_interventions" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_material_movements" TO "anon";
GRANT SELECT,INSERT,MAINTAIN ON TABLE "public"."evo_material_movements" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_material_movements" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_materials" TO "anon";
GRANT SELECT,INSERT,MAINTAIN,UPDATE ON TABLE "public"."evo_materials" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_materials" TO "service_role";



GRANT ALL ON TABLE "public"."evo_operating_expenses" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_operating_expenses" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_priority_task_events" TO "service_role";



GRANT ALL ON TABLE "public"."evo_priority_task_updates" TO "service_role";



GRANT ALL ON TABLE "public"."evo_priority_tasks" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."evo_project_closeout_mappings" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."evo_project_closeout_mappings" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_project_closeout_mappings" TO "service_role";



GRANT ALL ON TABLE "public"."evo_project_finance" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_project_finance" TO "authenticated";



GRANT SELECT,USAGE ON SEQUENCE "public"."evo_project_number_seq" TO "service_role";
GRANT SELECT,USAGE ON SEQUENCE "public"."evo_project_number_seq" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_project_payments" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_project_payments" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_project_text_report_items" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_project_text_report_items" TO "authenticated";



GRANT MAINTAIN ON TABLE "public"."evo_project_text_reports" TO "anon";
GRANT SELECT,INSERT,MAINTAIN,UPDATE ON TABLE "public"."evo_project_text_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_project_text_reports" TO "service_role";



GRANT ALL ON TABLE "public"."evo_teams" TO "service_role";



GRANT ALL ON TABLE "public"."evo_worker_gpon_report_items" TO "service_role";
GRANT SELECT ON TABLE "public"."evo_worker_gpon_report_items" TO "authenticated";



GRANT ALL ON TABLE "public"."evo_worker_payroll" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."evo_worker_payroll" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."evo_worker_project_work_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_worker_project_work_entries" TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."evo_worker_work_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."evo_worker_work_reports" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."lot4_ferizaj_catalog" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."lot4_ferizaj_catalog" TO "authenticated";
GRANT ALL ON TABLE "public"."lot4_ferizaj_catalog" TO "service_role";



GRANT ALL ON TABLE "public"."positions" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."project_position_prices" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."project_position_prices" TO "authenticated";
GRANT ALL ON TABLE "public"."project_position_prices" TO "service_role";



GRANT MAINTAIN ON TABLE "public"."project_positions" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."project_positions" TO "authenticated";
GRANT ALL ON TABLE "public"."project_positions" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."projects" TO "authenticated";
GRANT ALL ON TABLE "public"."projects" TO "service_role";



GRANT ALL ON TABLE "public"."push_reminder_deliveries" TO "service_role";



GRANT ALL ON TABLE "public"."push_reminder_runs" TO "service_role";



GRANT ALL ON TABLE "public"."push_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."work_position_prices" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."work_position_prices" TO "authenticated";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."work_positions" TO "authenticated";
GRANT ALL ON TABLE "public"."work_positions" TO "service_role";



GRANT ALL ON TABLE "public"."work_reports_archive" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,USAGE ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";



































