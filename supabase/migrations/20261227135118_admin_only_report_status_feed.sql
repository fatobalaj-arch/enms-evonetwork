revoke all on table public.evo_worker_report_status_feed from anon, authenticated;
grant select on table public.evo_worker_report_status_feed to authenticated;
drop policy if exists evo_worker_report_status_feed_read on public.evo_worker_report_status_feed;
drop policy if exists evo_worker_report_status_feed_admin_read on public.evo_worker_report_status_feed;
create policy evo_worker_report_status_feed_admin_read
 on public.evo_worker_report_status_feed for select to authenticated
 using ((select private.is_admin()));