-- EVO admin configuration persistence. Additive and isolated from worker/operational tables.
create table public.evo_admin_config (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default 0 check (revision >= 0),
  config_json jsonb not null default '{}'::jsonb check (jsonb_typeof(config_json) = 'object'),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table public.evo_admin_config_history (
  id bigint generated always as identity primary key,
  revision bigint not null unique check (revision >= 0),
  config_json jsonb not null check (jsonb_typeof(config_json) = 'object'),
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  change_group text not null check (length(change_group) between 1 and 80)
);

alter table public.evo_admin_config enable row level security;
alter table public.evo_admin_config_history enable row level security;

revoke all on public.evo_admin_config from public, anon, authenticated;
revoke all on public.evo_admin_config_history from public, anon, authenticated;
grant select, insert, update on public.evo_admin_config to service_role;
grant select, insert on public.evo_admin_config_history to service_role;
grant usage, select on sequence public.evo_admin_config_history_id_seq to service_role;

create or replace function public.evo_admin_config_apply(
  p_expected_revision bigint,
  p_config_json jsonb,
  p_changed_by uuid,
  p_change_group text
) returns table(revision bigint, config_json jsonb)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_revision bigint;
  next_revision bigint;
begin
  if p_expected_revision is null or p_expected_revision < 0
     or jsonb_typeof(p_config_json) is distinct from 'object'
     or p_changed_by is null
     or p_change_group is null
     or length(p_change_group) not between 1 and 80 then
    raise exception 'invalid_config_payload' using errcode = '22023';
  end if;

  insert into public.evo_admin_config(singleton, revision, config_json)
  values (true, 0, '{}'::jsonb)
  on conflict (singleton) do nothing;

  select c.revision into current_revision
  from public.evo_admin_config as c
  where c.singleton = true
  for update;

  if current_revision <> p_expected_revision then
    raise exception 'config_revision_conflict' using errcode = '40001';
  end if;

  next_revision := current_revision + 1;

  update public.evo_admin_config as c
  set revision = next_revision,
      config_json = p_config_json,
      updated_by = p_changed_by,
      updated_at = now()
  where c.singleton = true;

  insert into public.evo_admin_config_history(revision, config_json, changed_by, change_group)
  values (next_revision, p_config_json, p_changed_by, p_change_group);

  return query
  select c.revision, c.config_json
  from public.evo_admin_config as c
  where c.singleton = true;
end;
$$;

revoke all on function public.evo_admin_config_apply(bigint, jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.evo_admin_config_apply(bigint, jsonb, uuid, text) to service_role;
