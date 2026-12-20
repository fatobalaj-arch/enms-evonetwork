create table if not exists public.evo_worker_guidelines (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 12000),
  is_active boolean not null default true,
  display_order integer not null default 0,
  starts_on date,
  ends_on date,
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evo_worker_guidelines_valid_dates check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
alter table public.evo_worker_guidelines enable row level security;
drop policy if exists "evo_worker_guidelines_read_authenticated" on public.evo_worker_guidelines;
create policy "evo_worker_guidelines_read_authenticated"
on public.evo_worker_guidelines for select to authenticated
using (true);
drop policy if exists "evo_worker_guidelines_admin_insert" on public.evo_worker_guidelines;
create policy "evo_worker_guidelines_admin_insert"
on public.evo_worker_guidelines for insert to authenticated
with check (public.is_admin() and (created_by is null or created_by = auth.uid()));
drop policy if exists "evo_worker_guidelines_admin_update" on public.evo_worker_guidelines;
create policy "evo_worker_guidelines_admin_update"
on public.evo_worker_guidelines for update to authenticated
using (public.is_admin())
with check (public.is_admin() and (updated_by is null or updated_by = auth.uid()));
drop policy if exists "evo_worker_guidelines_admin_delete" on public.evo_worker_guidelines;
create policy "evo_worker_guidelines_admin_delete"
on public.evo_worker_guidelines for delete to authenticated
using (public.is_admin());
grant select on public.evo_worker_guidelines to authenticated;
grant insert, update, delete on public.evo_worker_guidelines to authenticated;
insert into public.evo_worker_guidelines (title, body, is_active, display_order)
select
 'PËRGJEGJËSITË DHE KUSHTET NË PUNË',
 'AKTIVITETI I EVO: Ndërtim dhe mirëmbajtje e rrjeteve telekomunikuese dhe fibrës optike • Hapje dhe mbulim kanalesh • Vendosje gypash dhe shtrirje kabllosh • Punime në puseta • Spaisim dhe lidhje të fibrave • Montim FDB/FT • Instalime te klientët dhe intervenime në terren. KUSHTET: Respekt ndaj klientëve dhe kolegëve • Punë e pastër dhe cilësore • Kujdes gjatë punimeve dhe ruajtje e ambientit • Pa zhurma dhe sjellje të pahijshme.',
 true,
 0
where not exists (select 1 from public.evo_worker_guidelines);