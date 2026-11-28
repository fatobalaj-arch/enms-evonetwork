
grant select, insert, update, delete on table public.work_positions to authenticated;
drop policy if exists "positions_admin" on public.work_positions;
create policy "positions_admin" on public.work_positions
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));
drop policy if exists "positions_read" on public.work_positions;
create policy "positions_read" on public.work_positions
for select to authenticated
using ((is_active is true or (select public.is_admin()))
  and ((select public.is_admin()) or (select public.evo_has_gps_consent())));

grant select, insert, update, delete on table public.work_position_prices to authenticated;
drop policy if exists "work_position_prices_admin" on public.work_position_prices;
drop policy if exists "Admins can delete work position prices" on public.work_position_prices;
drop policy if exists "Admins can insert work position prices" on public.work_position_prices;
drop policy if exists "Admins can read work position prices" on public.work_position_prices;
drop policy if exists "Admins can update work position prices" on public.work_position_prices;
drop policy if exists "work_position_prices_admin_insert_no_gps" on public.work_position_prices;
drop policy if exists "work_position_prices_admin_update_no_gps" on public.work_position_prices;
create policy "work_position_prices_admin" on public.work_position_prices
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));
