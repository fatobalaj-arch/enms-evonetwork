
drop policy if exists evo_director_daily_reports_admin_write on public.evo_director_daily_reports;
create policy evo_director_daily_reports_admin_insert on public.evo_director_daily_reports for insert to authenticated with check(private.is_admin());
create policy evo_director_daily_reports_admin_update on public.evo_director_daily_reports for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_director_daily_reports_admin_delete on public.evo_director_daily_reports for delete to authenticated using(private.is_admin());

drop policy if exists evo_director_daily_report_status_admin_write on public.evo_director_daily_report_status;
create policy evo_director_daily_report_status_admin_insert on public.evo_director_daily_report_status for insert to authenticated with check(private.is_admin());
create policy evo_director_daily_report_status_admin_update on public.evo_director_daily_report_status for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy evo_director_daily_report_status_admin_delete on public.evo_director_daily_report_status for delete to authenticated using(private.is_admin());
