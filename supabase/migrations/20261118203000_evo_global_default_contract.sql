-- EVO global default contract for all active and newly created projects.
create table if not exists public.evo_contract_settings (
  singleton boolean primary key default true check (singleton),
  default_contract_id uuid not null references public.evo_contracts(id) on delete restrict,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create table if not exists public.evo_contract_default_history (
  id uuid primary key default gen_random_uuid(),
  old_contract_id uuid references public.evo_contracts(id),
  new_contract_id uuid not null references public.evo_contracts(id),
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now(),
  note text
);
alter table public.evo_contract_settings enable row level security;
alter table public.evo_contract_default_history enable row level security;
drop policy if exists evo_contract_settings_admin_read on public.evo_contract_settings;
create policy evo_contract_settings_admin_read on public.evo_contract_settings
 for select to authenticated using (public.is_admin());
drop policy if exists evo_contract_history_admin_read on public.evo_contract_default_history;
create policy evo_contract_history_admin_read on public.evo_contract_default_history
 for select to authenticated using (public.is_admin());
insert into public.evo_contract_settings(singleton,default_contract_id)
select true,id from public.evo_contracts
where status='active' and category='Punët ndërtimore dhe profesionale'
order by created_at desc limit 1
on conflict(singleton) do nothing;
create or replace function public.evo_apply_default_contract_to_project()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.contract_id is null then
    select default_contract_id into new.contract_id
    from public.evo_contract_settings where singleton=true;
  end if;
  return new;
end;
$$;
drop trigger if exists evo_projects_default_contract on public.projects;
create trigger evo_projects_default_contract before insert on public.projects
for each row execute function public.evo_apply_default_contract_to_project();
create or replace function public.evo_set_default_contract(p_contract_id uuid,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_old uuid; v_updated integer;
begin
  if not public.is_admin() then raise exception 'Vetëm administratori mund të ndryshojë kontratën aktive.'; end if;
  if not exists(select 1 from public.evo_contracts where id=p_contract_id and status='active'
    and category='Punët ndërtimore dhe profesionale') then
    raise exception 'Kontrata e zgjedhur nuk është aktive ose nuk është e kategorisë së lejuar.';
  end if;
  select default_contract_id into v_old from public.evo_contract_settings where singleton=true for update;
  insert into public.evo_contract_settings(singleton,default_contract_id,updated_by,updated_at)
  values(true,p_contract_id,auth.uid(),now())
  on conflict(singleton) do update set default_contract_id=excluded.default_contract_id,
    updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  if v_old is distinct from p_contract_id then
    insert into public.evo_contract_default_history(old_contract_id,new_contract_id,changed_by,note)
    values(v_old,p_contract_id,auth.uid(),nullif(trim(p_note),''));
  end if;
  update public.projects set contract_id=p_contract_id
  where status='active' and contract_id is distinct from p_contract_id;
  get diagnostics v_updated = row_count;
  return jsonb_build_object('success',true,'default_contract_id',p_contract_id,'projects_updated',v_updated);
end;
$$;
revoke all on function public.evo_set_default_contract(uuid,text) from public;
grant execute on function public.evo_set_default_contract(uuid,text) to authenticated;
