drop policy if exists work_position_prices_admin on public.work_position_prices;
create policy work_position_prices_admin_read on public.work_position_prices for select to authenticated using (public.is_admin());
