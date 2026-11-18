begin;

-- Detailed expense reports for customer interventions are separate from work reports.
-- Closing a ticket never creates one; a worker must explicitly submit it.
create table if not exists public.evo_intervention_expense_reports (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.evo_interventions(id) on delete restrict,
  worker_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','review_required')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  calculated_total numeric(14,2) not null default 0 check (calculated_total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.evo_intervention_expense_report_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.evo_intervention_expense_reports(id) on delete cascade,
  position_id uuid not null references public.work_positions(id) on delete restrict,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (char_length(btrim(unit)) between 1 and 40),
  description text not null default '' check (char_length(description) <= 1000),
  unit_price_snapshot numeric(14,4) not null check (unit_price_snapshot >= 0),
  line_total numeric(14,2) generated always as (round(quantity * unit_price_snapshot, 2)) stored,
  created_at timestamptz not null default now(),
  unique(report_id, position_id)
);

create index if not exists evo_intervention_expense_reports_worker_idx
  on public.evo_intervention_expense_reports(worker_id, submitted_at desc);
create index if not exists evo_intervention_expense_report_items_report_idx
  on public.evo_intervention_expense_report_items(report_id);

alter table public.evo_intervention_expense_reports enable row level security;
alter table public.evo_intervention_expense_report_items enable row level security;
revoke all on public.evo_intervention_expense_reports from anon, authenticated;
revoke all on public.evo_intervention_expense_report_items from anon, authenticated;
grant select on public.evo_intervention_expense_reports to authenticated;
grant select on public.evo_intervention_expense_report_items to authenticated;
grant all on public.evo_intervention_expense_reports to service_role;
grant all on public.evo_intervention_expense_report_items to service_role;

drop policy if exists evo_intervention_expense_reports_admin_read on public.evo_intervention_expense_reports;
create policy evo_intervention_expense_reports_admin_read
  on public.evo_intervention_expense_reports for select to authenticated
  using (private.is_admin());

drop policy if exists evo_intervention_expense_report_items_admin_read on public.evo_intervention_expense_report_items;
create policy evo_intervention_expense_report_items_admin_read
  on public.evo_intervention_expense_report_items for select to authenticated
  using (private.is_admin());

create or replace function public.evo_submit_intervention_expense_report(
  p_ticket_id uuid,
  p_worker_id uuid,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.evo_interventions%rowtype;
  v_report_id uuid;
  v_total numeric(14,2);
  v_count integer;
begin
  if p_ticket_id is null or p_worker_id is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 100 then
    raise exception 'Raporti i shpenzimeve duhet të ketë 1 deri në 100 pozicione.';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = p_worker_id and role = 'worker' and is_active is distinct from false
  ) then
    raise exception 'Llogaria e punëtorit nuk është aktive.';
  end if;

  select * into v_ticket
  from public.evo_interventions
  where id = p_ticket_id
  for update;
  if not found then raise exception 'Intervenimi nuk u gjet.'; end if;
  if v_ticket.claimed_by is distinct from p_worker_id then
    raise exception 'Vetëm punëtori që e ka marrë intervenimin mund të dërgojë shpenzime.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
    where x.position_id is null or x.quantity is null or x.quantity <= 0
       or x.quantity > 100000000
       or nullif(trim(coalesce(x.unit,'')), '') is null or length(x.unit) > 40
       or length(coalesce(x.description,'')) > 1000
  ) then
    raise exception 'Pozicionet ose sasitë e shpenzimeve nuk janë të vlefshme.';
  end if;

  select count(*) into v_count
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text);
  if v_count <> jsonb_array_length(p_items) then
    raise exception 'Një ose më shumë pozicione nuk janë të vlefshme.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
    left join public.work_positions p on p.id=x.position_id and p.is_active is distinct from false
    left join public.work_position_prices pr on pr.position_id=x.position_id
    where p.id is null or pr.position_id is null
  ) then
    raise exception 'Mungon pozicioni aktiv ose çmimi në katalog. Raporti nuk u dërgua.';
  end if;

  select id into v_report_id
  from public.evo_intervention_expense_reports
  where ticket_id=p_ticket_id;
  if v_report_id is not null then
    return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',true);
  end if;

  select round(sum(x.quantity * pr.price),2) into v_total
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
  join public.work_position_prices pr on pr.position_id=x.position_id;

  insert into public.evo_intervention_expense_reports
    (ticket_id,worker_id,status,calculated_total)
  values (p_ticket_id,p_worker_id,'pending',coalesce(v_total,0))
  returning id into v_report_id;

  insert into public.evo_intervention_expense_report_items
    (report_id,position_id,quantity,unit,description,unit_price_snapshot)
  select v_report_id,x.position_id,x.quantity,trim(x.unit),
         left(coalesce(x.description,''),1000),pr.price
  from jsonb_to_recordset(p_items) as x(position_id uuid, quantity numeric, unit text, description text)
  join public.work_position_prices pr on pr.position_id=x.position_id;

  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details)
  values (p_ticket_id,p_worker_id,'expense_report_submitted',
          jsonb_build_object('report_id',v_report_id,'item_count',v_count));

  return jsonb_build_object('ok',true,'report_id',v_report_id,'duplicate_prevented',false);
end;
$$;

revoke all on function public.evo_submit_intervention_expense_report(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.evo_submit_intervention_expense_report(uuid,uuid,jsonb) to service_role;

commit;
