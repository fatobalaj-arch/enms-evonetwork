create table if not exists public.evo_work_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  accepted_ip text,
  user_agent text,
  created_at timestamptz not null default now(),
  constraint evo_work_terms_acceptances_user_version_key unique (user_id, terms_version)
);
create index if not exists evo_work_terms_acceptances_user_accepted_idx
  on public.evo_work_terms_acceptances (user_id, accepted_at desc);
alter table public.evo_work_terms_acceptances enable row level security;
revoke all on public.evo_work_terms_acceptances from anon, authenticated;
grant all on public.evo_work_terms_acceptances to service_role;