create or replace function public.evo_validate_annual_leave_request()
returns trigger
language plpgsql
security definer
set search_path to 'public','pg_temp'
as $function$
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
  if new.start_date < date '2027-01-01' then
    raise exception 'Pushimet vjetore në EVO hyjnë në fuqi nga 1 janari 2027.';
  end if;
  if new.end_date < new.start_date or extract(year from new.start_date)::integer <> new.calendar_year or extract(year from new.end_date)::integer <> new.calendar_year then
    raise exception 'Kërkesa duhet të jetë brenda të njëjtit vit kalendarik.';
  end if;
  if new.start_date < current_date + 15 then
    raise exception 'Kërkesa duhet të dërgohet së paku 15 ditë para fillimit të pushimit.';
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
end;
$function$;