
create table if not exists public.evo_annual_leave_settings (
  worker_id uuid primary key references public.profiles(id) on delete cascade,
  employment_start_date date not null,
  service_start_date date,
  additional_days integer not null default 0 check (additional_days between 0 and 30),
  hazardous_work boolean not null default false,
  annual_days_override numeric(5,2),
  notes text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  check (annual_days_override is null or annual_days_override between 0 and 60)
);
create table if not exists public.evo_annual_leave_holidays (
  holiday_date date primary key,
  title text not null,
  is_variable boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.evo_annual_leave_requests (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.profiles(id) on delete cascade,
  calendar_year integer not null check (calendar_year between 2020 and 2100),
  start_date date not null,
  end_date date not null,
  requested_days numeric(5,2) not null default 0,
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decision_number text,
  decision_note text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (extract(year from start_date)::integer = calendar_year and extract(year from end_date)::integer = calendar_year)
);
create index if not exists evo_annual_leave_requests_worker_year_idx
  on public.evo_annual_leave_requests(worker_id,calendar_year,status);
alter table public.evo_annual_leave_settings enable row level security;
alter table public.evo_annual_leave_holidays enable row level security;
alter table public.evo_annual_leave_requests enable row level security;
drop policy if exists evo_leave_settings_admin_all on public.evo_annual_leave_settings;
create policy evo_leave_settings_admin_all on public.evo_annual_leave_settings
 for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_leave_settings_worker_read on public.evo_annual_leave_settings;
create policy evo_leave_settings_worker_read on public.evo_annual_leave_settings
 for select to authenticated using (worker_id = (select auth.uid()));
drop policy if exists evo_leave_holidays_read on public.evo_annual_leave_holidays;
create policy evo_leave_holidays_read on public.evo_annual_leave_holidays
 for select to authenticated using (true);
drop policy if exists evo_leave_holidays_admin_all on public.evo_annual_leave_holidays;
create policy evo_leave_holidays_admin_all on public.evo_annual_leave_holidays
 for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists evo_leave_requests_worker_read on public.evo_annual_leave_requests;
create policy evo_leave_requests_worker_read on public.evo_annual_leave_requests
 for select to authenticated using (worker_id = (select auth.uid()) or public.is_admin());
drop policy if exists evo_leave_requests_worker_insert on public.evo_annual_leave_requests;
create policy evo_leave_requests_worker_insert on public.evo_annual_leave_requests
 for insert to authenticated with check (worker_id = (select auth.uid()) and status = 'pending' and requested_days = 0 and decided_by is null);
drop policy if exists evo_leave_requests_admin_update on public.evo_annual_leave_requests;
create policy evo_leave_requests_admin_update on public.evo_annual_leave_requests
 for update to authenticated using (public.is_admin()) with check (public.is_admin());
create or replace function public.evo_count_annual_leave_days(p_start date,p_end date)
returns integer language sql stable security invoker set search_path=public,pg_temp as $$
 select count(*)::integer
 from generate_series(p_start,p_end,interval '1 day') d
 where extract(isodow from d) < 6
 and not exists (select 1 from public.evo_annual_leave_holidays h where h.holiday_date=d::date);
$$;
create or replace function public.evo_validate_annual_leave_request()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  cfg public.evo_annual_leave_settings%rowtype;
  quota numeric(5,2);
  already_reserved numeric(7,2);
  work_days integer;
  service_years integer;
  months_worked integer;
begin
  if auth.uid() is null or new.worker_id <> auth.uid() then
    raise exception 'Kërkesa duhet të dërgohet nga llogaria e punëtorit.';
  end if;
  if new.status <> 'pending' or new.decided_by is not null then
    raise exception 'Kërkesa e re duhet të jetë në pritje.';
  end if;
  if new.start_date < current_date or new.end_date < new.start_date then
    raise exception 'Datat e pushimit nuk janë të vlefshme.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.worker_id::text || ':' || new.calendar_year::text,0));
  select * into cfg from public.evo_annual_leave_settings where worker_id=new.worker_id;
  if not found then
    raise exception 'Administratori duhet të plotësojë datën e fillimit të punës para kërkesës për pushim.';
  end if;
  work_days := public.evo_count_annual_leave_days(new.start_date,new.end_date);
  if work_days < 1 then raise exception 'Periudha nuk përmban ditë pune.'; end if;
  service_years := greatest(0,extract(year from age(make_date(new.calendar_year,12,31),coalesce(cfg.service_start_date,cfg.employment_start_date)))::integer);
  quota := coalesce(cfg.annual_days_override,case when cfg.hazardous_work then 30 else 20 end)
           + floor(service_years/5)::integer + cfg.additional_days;
  if extract(year from cfg.employment_start_date)::integer = new.calendar_year then
    months_worked := greatest(0,least(12,12-extract(month from cfg.employment_start_date)::integer+1));
    quota := least(quota,months_worked*1.5);
  end if;
  select coalesce(sum(requested_days),0) into already_reserved
    from public.evo_annual_leave_requests
    where worker_id=new.worker_id and calendar_year=new.calendar_year and status in ('pending','approved');
  if already_reserved + work_days > quota then
    raise exception 'Kërkesa tejkalon kuotën e mbetur. Kuota: %, të rezervuara: %, kërkesa: % ditë.',quota,already_reserved,work_days;
  end if;
  new.requested_days := work_days;
  return new;
end $$;
drop trigger if exists evo_annual_leave_validate_before_insert on public.evo_annual_leave_requests;
create trigger evo_annual_leave_validate_before_insert
 before insert on public.evo_annual_leave_requests
 for each row execute function public.evo_validate_annual_leave_request();
revoke all on function public.evo_validate_annual_leave_request() from public,anon,authenticated;
grant select on public.evo_annual_leave_settings,public.evo_annual_leave_holidays,public.evo_annual_leave_requests to authenticated;
grant insert on public.evo_annual_leave_requests to authenticated;
grant insert,update,delete on public.evo_annual_leave_settings,public.evo_annual_leave_holidays to authenticated;
grant update on public.evo_annual_leave_requests to authenticated;
insert into public.evo_annual_leave_holidays(holiday_date,title)
select make_date(y,m,d),title
from generate_series(2026,2035) y
cross join (values (1,1,'Viti i Ri'),(1,2,'Viti i Ri'),(2,17,'Dita e Pavarësisë')) v(m,d,title)
on conflict (holiday_date) do nothing;
