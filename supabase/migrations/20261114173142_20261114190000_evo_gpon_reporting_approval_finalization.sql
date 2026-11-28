
create table if not exists public.evo_gpon_reports (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 report_date date not null,
 location text,
 submitted_by uuid not null references public.profiles(id),
 submitter_name text not null,
 description text,
 status text not null default 'submitted' check (status in ('submitted','approved','returned')),
 submitted_at timestamptz not null default now(),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists evo_gpon_reports_project_date_idx on public.evo_gpon_reports(project_id,report_date desc);
create index if not exists evo_gpon_reports_status_idx on public.evo_gpon_reports(project_id,status,submitted_at desc);

create table if not exists public.evo_gpon_report_items (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.evo_gpon_reports(id) on delete cascade,
 position_id uuid references public.project_positions(id) on delete set null,
 position_code text,
 position_name text not null,
 category text,
 unit text not null,
 quantity numeric(14,3) not null check(quantity > 0),
 unit_price numeric(14,4) check(unit_price is null or unit_price >= 0),
 note text,
 approved_quantity numeric(14,3) check(approved_quantity is null or approved_quantity >= 0),
 approved_unit_price numeric(14,4) check(approved_unit_price is null or approved_unit_price >= 0),
 created_at timestamptz not null default now()
);
create index if not exists evo_gpon_report_items_report_idx on public.evo_gpon_report_items(report_id);

create table if not exists public.evo_gpon_report_events (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.evo_gpon_reports(id) on delete restrict,
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('submitted','approved','returned','edited')),
 note text,
 payload jsonb,
 created_at timestamptz not null default now()
);
create index if not exists evo_gpon_report_events_report_idx on public.evo_gpon_report_events(report_id,created_at);

create table if not exists public.evo_gpon_finalizations (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 finalized_by uuid not null references public.profiles(id),
 finalized_at timestamptz not null default now(),
 title text not null default 'Kolaudimi final – Rahovica GPON',
 report_count integer not null,
 notes text,
 unique(project_id)
);
create table if not exists public.evo_gpon_finalization_items (
 id uuid primary key default gen_random_uuid(),
 finalization_id uuid not null references public.evo_gpon_finalizations(id) on delete restrict,
 position_code text,
 position_name text not null,
 category text,
 unit text not null,
 approved_quantity numeric(14,3) not null,
 unit_price numeric(14,4),
 total numeric(16,4),
 source_report_ids uuid[] not null default '{}'
);
create index if not exists evo_gpon_finalization_items_idx on public.evo_gpon_finalization_items(finalization_id,position_name);

alter table public.evo_gpon_reports enable row level security;
alter table public.evo_gpon_report_items enable row level security;
alter table public.evo_gpon_report_events enable row level security;
alter table public.evo_gpon_finalizations enable row level security;
alter table public.evo_gpon_finalization_items enable row level security;

revoke all on public.evo_gpon_reports,public.evo_gpon_report_items,public.evo_gpon_report_events,public.evo_gpon_finalizations,public.evo_gpon_finalization_items from anon;
grant select,insert,update on public.evo_gpon_reports,public.evo_gpon_report_items to authenticated;
grant select,insert on public.evo_gpon_report_events to authenticated;
grant select on public.evo_gpon_finalizations,public.evo_gpon_finalization_items to authenticated;

drop policy if exists evo_gpon_reports_read on public.evo_gpon_reports;
create policy evo_gpon_reports_read on public.evo_gpon_reports for select to authenticated using ((select is_admin()) or submitted_by=(select auth.uid()));
drop policy if exists evo_gpon_reports_submit on public.evo_gpon_reports;
create policy evo_gpon_reports_submit on public.evo_gpon_reports for insert to authenticated with check (submitted_by=(select auth.uid()) and status='submitted');
drop policy if exists evo_gpon_reports_admin_update on public.evo_gpon_reports;
create policy evo_gpon_reports_admin_update on public.evo_gpon_reports for update to authenticated using ((select is_admin())) with check ((select is_admin()));

drop policy if exists evo_gpon_report_items_read on public.evo_gpon_report_items;
create policy evo_gpon_report_items_read on public.evo_gpon_report_items for select to authenticated using (exists(select 1 from public.evo_gpon_reports r where r.id=report_id and ((select is_admin()) or r.submitted_by=(select auth.uid()))));
drop policy if exists evo_gpon_report_items_submit on public.evo_gpon_report_items;
create policy evo_gpon_report_items_submit on public.evo_gpon_report_items for insert to authenticated with check (exists(select 1 from public.evo_gpon_reports r where r.id=report_id and r.submitted_by=(select auth.uid()) and r.status='submitted'));
drop policy if exists evo_gpon_report_items_admin_update on public.evo_gpon_report_items;
create policy evo_gpon_report_items_admin_update on public.evo_gpon_report_items for update to authenticated using ((select is_admin())) with check ((select is_admin()));

drop policy if exists evo_gpon_report_events_read on public.evo_gpon_report_events;
create policy evo_gpon_report_events_read on public.evo_gpon_report_events for select to authenticated using (exists(select 1 from public.evo_gpon_reports r where r.id=report_id and ((select is_admin()) or r.submitted_by=(select auth.uid()))));
drop policy if exists evo_gpon_report_events_insert on public.evo_gpon_report_events;
create policy evo_gpon_report_events_insert on public.evo_gpon_report_events for insert to authenticated with check (actor_id=(select auth.uid()));

drop policy if exists evo_gpon_finalizations_read on public.evo_gpon_finalizations;
create policy evo_gpon_finalizations_read on public.evo_gpon_finalizations for select to authenticated using ((select is_admin()));
drop policy if exists evo_gpon_finalization_items_read on public.evo_gpon_finalization_items;
create policy evo_gpon_finalization_items_read on public.evo_gpon_finalization_items for select to authenticated using (exists(select 1 from public.evo_gpon_finalizations f where f.id=finalization_id and (select is_admin())));

comment on table public.evo_gpon_reports is 'Raporte pune të dorëzuara për projektet e zgjerimit GPON; proces i ndarë nga instalimet e klientëve.';
comment on table public.evo_gpon_finalizations is 'Snapshot i pandryshueshëm i kolaudimit final të projektit GPON.';
