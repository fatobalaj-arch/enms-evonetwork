# EVO admin configuration registry — reviewed migration draft

> Draft only. Do not apply to production until the migration baseline is reconciled and this SQL has been tested in an isolated Supabase project.

## Design guarantees
- Configuration is metadata only; it cannot update operational tables.
- Browser clients receive no direct write policy.
- The RPC uses SECURITY INVOKER; service_role receives only the table privileges it needs and is the sole execution grantee.
- Server writes require a verified Supabase user, active admin profile, and EVO owner check in the API.
- Revision compare-and-swap and audit insertion happen in one PostgreSQL transaction.
- History is append-only for the API role; clients cannot edit or delete it.
- RLS is enabled on both tables. No authenticated client policies are created.

## Proposed SQL

```sql
create table if not exists public.evo_admin_config (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default 0 check (revision >= 0),
  config_json jsonb not null default '{}'::jsonb check (jsonb_typeof(config_json) = 'object'),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.evo_admin_config_history (
  id bigint generated always as identity primary key,
  revision bigint not null unique check (revision >= 0),
  config_json jsonb not null check (jsonb_typeof(config_json) = 'object'),
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  change_group text not null check (length(change_group) between 1 and 80)
);

alter table public.evo_admin_config enable row level security;
alter table public.evo_admin_config_history enable row level security;

revoke all on public.evo_admin_config from anon, authenticated;
revoke all on public.evo_admin_config_history from anon, authenticated;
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
```

## Required pre-deployment checks
1. Confirm `service_role` exists as the intended server-only role in this Supabase project.
2. Verify the service key is never bundled into browser assets.
3. Confirm SECURITY INVOKER, function ownership, and execution grants after migration.
4. Test concurrent writes: exactly one writer may succeed for a given expected revision.
5. Test rollback using a new forward revision; never delete or rewrite history rows.
6. Test that anon/authenticated cannot read or write either table or execute the RPC.
7. Test owner/admin denial paths at the API layer.
8. Confirm no policies or grants for worker roles were modified.

## Important implementation note
The API must validate each submitted group and field using `lib/evo-admin-config.cjs`, read the current complete configuration, merge only the permitted group, and call the RPC with the expected revision. Rollback must also be a new revision through the same RPC, restoring a selected historical JSON snapshot. Never accept arbitrary SQL, table names, or raw JSON keys from the browser.
