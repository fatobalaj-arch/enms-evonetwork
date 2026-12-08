begin;
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- Capture the single active administrator as the immutable EVO owner at migration time.
-- Abort rather than guessing if the owner boundary is ambiguous.
create table if not exists private.evo_owner_identity (
  singleton boolean primary key default true check (singleton is true),
  owner_user_id uuid not null unique references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
revoke all on table private.evo_owner_identity from public, anon, authenticated, service_role;

do $$
declare v_admin_count integer; v_owner_id uuid;
begin
  select count(*) into v_admin_count
  from public.profiles
  where role='admin' and is_active is true;
  select id into v_owner_id
  from public.profiles
  where role='admin' and is_active is true
  order by id
  limit 1;
  if v_admin_count <> 1 or v_owner_id is null then
    raise exception 'EVO owner bootstrap aborted: expected exactly one active admin profile, found %.', v_admin_count;
  end if;
  insert into private.evo_owner_identity(singleton, owner_user_id)
  values (true, v_owner_id)
  on conflict (singleton) do nothing;
  if not exists (
    select 1 from private.evo_owner_identity where singleton is true and owner_user_id=v_owner_id
  ) then
    raise exception 'EVO owner bootstrap conflict: stored owner differs from the sole active administrator.';
  end if;
end $$;

create table if not exists private.evo_security_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_table text not null,
  entity_key text,
  before_hash text,
  after_hash text,
  created_at timestamptz not null default now()
);
revoke all on table private.evo_security_audit from public, anon, authenticated, service_role;

create or replace function private.is_evo_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from private.evo_owner_identity o
    join public.profiles p on p.id=o.owner_user_id
    where o.singleton is true
      and o.owner_user_id=(select auth.uid())
      and p.role='admin'
      and p.is_active is true
  );
$$;
revoke all on function private.is_evo_owner() from public, anon;
grant execute on function private.is_evo_owner() to authenticated, service_role;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.is_evo_owner(); $$;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;

create or replace function public.is_admin() returns boolean
language sql stable set search_path = ''
as $$ select private.is_admin(); $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

create or replace function private.evo_reset_work_reports(p_period_label text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
 v_admin uuid := auth.uid();
 v_report_count integer := 0;
 v_item_count integer := 0;
 v_data jsonb;
 v_period text := left(trim(coalesce(p_period_label, 'Mbyllje mujore')), 80);
begin
 if v_admin is null or not private.is_admin() then
   raise exception 'Vetëm pronari i verifikuar mund ta kryejë arkivimin.' using errcode='42501';
 end if;
 perform id from public.work_reports for update;
 select count(*) into v_report_count from public.work_reports;
 select count(*) into v_item_count from public.work_report_items;
 if v_report_count=0 then return jsonb_build_object('ok',true,'report_count',0,'item_count',0,'message','Nuk ka punime aktive për t’u pastruar.'); end if;
 select coalesce(jsonb_agg(jsonb_build_object('report',to_jsonb(r),'items',coalesce((select jsonb_agg(to_jsonb(i)) from public.work_report_items i where i.report_id=r.id),'[]'::jsonb) ) order by r.report_date,r.created_at),'[]'::jsonb) into v_data from public.work_reports r;
 insert into public.work_reports_archive(period_label,report_count,item_count,archived_by,archive_data) values(v_period,v_report_count,v_item_count,v_admin,v_data);
 delete from public.work_report_items where true;
 delete from public.work_reports where true;
 insert into private.evo_security_audit(actor_id,action,entity_table,entity_key,after_hash) values(v_admin,'archive_and_reset','work_reports',v_period,md5(v_report_count::text||':'||v_item_count::text));
 return jsonb_build_object('ok',true,'report_count',v_report_count,'item_count',v_item_count,'period_label',v_period);
end; $$;
revoke all on function private.evo_reset_work_reports(text) from public, anon;
grant execute on function private.evo_reset_work_reports(text) to authenticated, service_role;

-- Preserve the public RPC contract while routing every call through the owner gate.
create or replace function public.evo_reset_work_reports(p_period_label text) returns jsonb
language sql set search_path = ''
as $$ select private.evo_reset_work_reports(p_period_label); $$;
revoke all on function public.evo_reset_work_reports(text) from public, anon;
grant execute on function public.evo_reset_work_reports(text) to authenticated;

create or replace function private.evo_audit_privileged_mutation() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
 v_before jsonb; v_after jsonb; v_key text;
begin
 if tg_table_name='projects' then
   if tg_op='UPDATE' and old.contract_id is not distinct from new.contract_id then return new; end if;
   if tg_op='INSERT' and new.contract_id is null then return new; end if;
 end if;
 if tg_op <> 'INSERT' then v_before := to_jsonb(old); end if;
 if tg_op <> 'DELETE' then v_after := to_jsonb(new); end if;
 v_key := coalesce(v_after->>'id',v_before->>'id',v_after->>'project_id',v_before->>'project_id');
 insert into private.evo_security_audit(actor_id,action,entity_table,entity_key,before_hash,after_hash)
 values(auth.uid(),lower(tg_op),tg_table_name,v_key,case when v_before is null then null else md5(v_before::text) end,case when v_after is null then null else md5(v_after::text) end);
 if tg_op='DELETE' then return old; else return new; end if;
end; $$;
revoke all on function private.evo_audit_privileged_mutation() from public, anon, authenticated;

drop trigger if exists evo_audit_contracts on public.evo_contracts;
create trigger evo_audit_contracts after insert or update or delete on public.evo_contracts for each row execute function private.evo_audit_privileged_mutation();
drop trigger if exists evo_audit_contract_items on public.evo_contract_items;
create trigger evo_audit_contract_items after insert or update or delete on public.evo_contract_items for each row execute function private.evo_audit_privileged_mutation();
drop trigger if exists evo_audit_contract_settings on public.evo_contract_settings;
create trigger evo_audit_contract_settings after insert or update or delete on public.evo_contract_settings for each row execute function private.evo_audit_privileged_mutation();
drop trigger if exists evo_audit_worker_salary_settings on public.evo_worker_salary_settings;
create trigger evo_audit_worker_salary_settings after insert or update or delete on public.evo_worker_salary_settings for each row execute function private.evo_audit_privileged_mutation();
drop trigger if exists evo_audit_worker_payroll on public.evo_worker_payroll;
create trigger evo_audit_worker_payroll after insert or update or delete on public.evo_worker_payroll for each row execute function private.evo_audit_privileged_mutation();
drop trigger if exists evo_audit_project_contract on public.projects;
create trigger evo_audit_project_contract after insert or update or delete on public.projects for each row execute function private.evo_audit_privileged_mutation();

commit;