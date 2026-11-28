-- ENMS: çmimet janë private për administratorët.
-- Punëtorët nuk mund t'i lexojnë apo ndryshojnë as përmes Supabase API.
begin;

alter table public.work_position_prices enable row level security;

revoke all on table public.work_position_prices from anon;
revoke all on table public.work_position_prices from authenticated;
grant select, insert, update, delete on table public.work_position_prices to authenticated;

drop policy if exists "Admins can read work position prices" on public.work_position_prices;
drop policy if exists "Admins can insert work position prices" on public.work_position_prices;
drop policy if exists "Admins can update work position prices" on public.work_position_prices;
drop policy if exists "Admins can delete work position prices" on public.work_position_prices;

create policy "Admins can read work position prices"
on public.work_position_prices
for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active is distinct from false
  )
);

create policy "Admins can insert work position prices"
on public.work_position_prices
for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active is distinct from false
  )
);

create policy "Admins can update work position prices"
on public.work_position_prices
for update to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active is distinct from false
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active is distinct from false
  )
);

create policy "Admins can delete work position prices"
on public.work_position_prices
for delete to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.is_active is distinct from false
  )
);

commit;
