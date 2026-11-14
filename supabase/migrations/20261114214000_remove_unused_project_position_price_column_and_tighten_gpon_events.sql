alter table public.project_positions drop column if exists unit_price;
drop policy if exists evo_gpon_report_events_insert on public.evo_gpon_report_events;
create policy evo_gpon_report_events_insert on public.evo_gpon_report_events
for insert to authenticated
with check (
 actor_id = (select auth.uid())
 and exists (
  select 1 from public.evo_gpon_reports r
  where r.id=evo_gpon_report_events.report_id
   and r.submitted_by=(select auth.uid())
   and r.status='submitted'
 )
);
