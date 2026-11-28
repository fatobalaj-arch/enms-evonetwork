
grant insert on table public.work_positions to authenticated;

drop policy if exists "work_positions_admin_insert_no_gps" on public.work_positions;
create policy "work_positions_admin_insert_no_gps"
on public.work_positions
for insert
to authenticated
with check ((select public.is_admin()));

drop policy if exists "work_position_prices_admin_insert_no_gps" on public.work_position_prices;
create policy "work_position_prices_admin_insert_no_gps"
on public.work_position_prices
for insert
to authenticated
with check ((select public.is_admin()));

drop policy if exists "work_position_prices_admin_update_no_gps" on public.work_position_prices;
create policy "work_position_prices_admin_update_no_gps"
on public.work_position_prices
for update
to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));
