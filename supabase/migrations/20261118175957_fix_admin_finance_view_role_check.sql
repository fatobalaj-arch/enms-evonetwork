
create or replace view public.evo_admin_work_reports
with (security_barrier = true)
as select wr.*
from public.work_reports wr
where exists (
  select 1 from public.profiles p
  where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
);

create or replace view public.evo_admin_work_report_items
with (security_barrier = true)
as select wi.*
from public.work_report_items wi
where exists (
  select 1 from public.profiles p
  where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
);

create or replace view public.evo_admin_project_work_entries
with (security_barrier = true)
as select pe.*
from public.project_work_entries pe
where exists (
  select 1 from public.profiles p
  where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
);

