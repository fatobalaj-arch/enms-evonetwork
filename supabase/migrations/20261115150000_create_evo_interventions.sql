create table if not exists public.evo_interventions (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null,
 location text not null,
 reference text not null,
 phone text,
 problem text not null,
 work_done text,
 expenses numeric(12,2),
 status text not null default 'open' check (status in ('open','closed')),
 created_by uuid not null references public.profiles(id),
 claimed_by uuid references public.profiles(id),
 claimed_at timestamptz,
 closed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 closed_at timestamptz,
 constraint evo_interventions_expenses_nonnegative check (expenses is null or expenses >= 0),
 constraint evo_interventions_close_fields check (
  (status='open' and closed_at is null) or
  (status='closed' and closed_at is not null and work_done is not null and expenses is not null)
 )
);
create index if not exists evo_interventions_status_created_idx on public.evo_interventions(status,created_at desc);
create index if not exists evo_interventions_customer_idx on public.evo_interventions(lower(customer_name));
create table if not exists public.evo_intervention_events (
 id uuid primary key default gen_random_uuid(),
 ticket_id uuid not null references public.evo_interventions(id) on delete restrict,
 actor_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('created','claimed','closed','reopened')),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists evo_intervention_events_ticket_created_idx on public.evo_intervention_events(ticket_id,created_at desc);
alter table public.evo_interventions enable row level security;
alter table public.evo_intervention_events enable row level security;
revoke all on public.evo_interventions from anon, authenticated;
revoke all on public.evo_intervention_events from anon, authenticated;
grant all on public.evo_interventions to service_role;
grant all on public.evo_intervention_events to service_role;

-- All state changes and their audit events happen in one PostgreSQL transaction.
create or replace function public.evo_intervention_mutate(
 p_action text,
 p_ticket_id uuid default null,
 p_actor_id uuid default null,
 p_customer_name text default null,
 p_location text default null,
 p_reference text default null,
 p_phone text default null,
 p_problem text default null,
 p_work_done text default null,
 p_expenses numeric default null,
 p_worker_name text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
 v_ticket public.evo_interventions%rowtype;
 v_now timestamptz := now();
 v_previous_work text;
 v_previous_expenses numeric;
begin
 if p_actor_id is null or not exists(select 1 from public.profiles where id=p_actor_id and is_active is distinct from false and role in ('admin','worker')) then
  raise exception 'Llogaria nuk është aktive.';
 end if;
 if p_action='create' then
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Vetëm administratori mund të hapë tiketë.'; end if;
  insert into public.evo_interventions(customer_name,location,reference,phone,problem,created_by,status)
  values(p_customer_name,p_location,p_reference,nullif(p_phone,''),p_problem,p_actor_id,'open')
  returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details)
  values(v_ticket.id,p_actor_id,'created',jsonb_build_object('customer_name',p_customer_name,'location',p_location,'reference',p_reference,'phone',p_phone,'problem',p_problem));
  return to_jsonb(v_ticket);
 end if;
 select * into v_ticket from public.evo_interventions where id=p_ticket_id for update;
 if not found then raise exception 'Tiketa nuk u gjet.' using errcode='P0002'; end if;
 if p_action='claim' then
  if exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Administratori nuk mund ta marrë tiketën.'; end if;
  if v_ticket.status<>'open' then raise exception 'Tiketa nuk është më e hapur.'; end if;
  if v_ticket.claimed_by is not null and v_ticket.claimed_by<>p_actor_id then raise exception 'Këtë intervenim e ka marrë tashmë një punëtor tjetër.'; end if;
  if v_ticket.claimed_by is null then
   update public.evo_interventions set claimed_by=p_actor_id,claimed_at=v_now where id=p_ticket_id returning * into v_ticket;
   insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'claimed',jsonb_build_object('worker_name',p_worker_name));
  end if;
  return to_jsonb(v_ticket);
 elsif p_action='close' then
  if v_ticket.status<>'open' then raise exception 'Tiketa është mbyllur më parë.'; end if;
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') and v_ticket.claimed_by is distinct from p_actor_id then raise exception 'Së pari merre përsipër këtë intervenim.'; end if;
  update public.evo_interventions set customer_name=p_customer_name,work_done=p_work_done,expenses=p_expenses,closed_by=p_actor_id,closed_at=v_now,status='closed' where id=p_ticket_id returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'closed',jsonb_build_object('customer_name',p_customer_name,'work_done',p_work_done,'expenses',p_expenses,'worker_name',p_worker_name,'closed_at',v_now));
  return to_jsonb(v_ticket);
 elsif p_action='reopen' then
  if not exists(select 1 from public.profiles where id=p_actor_id and role='admin') then raise exception 'Vetëm administratori mund ta rihapë tiketën.'; end if;
  if v_ticket.status<>'closed' then raise exception 'Tiketa nuk është e mbyllur.'; end if;
  v_previous_work:=v_ticket.work_done;v_previous_expenses:=v_ticket.expenses;
  update public.evo_interventions set status='open',closed_by=null,closed_at=null,work_done=null,expenses=null where id=p_ticket_id returning * into v_ticket;
  insert into public.evo_intervention_events(ticket_id,actor_id,event_type,details) values(p_ticket_id,p_actor_id,'reopened',jsonb_build_object('previous_work_done',v_previous_work,'previous_expenses',v_previous_expenses));
  return to_jsonb(v_ticket);
 end if;
 raise exception 'Veprimi nuk njihet.';
end;
$$;
revoke all on function public.evo_intervention_mutate(text,uuid,uuid,text,text,text,text,text,text,numeric,text) from public, anon, authenticated;
grant execute on function public.evo_intervention_mutate(text,uuid,uuid,text,text,text,text,text,text,numeric,text) to service_role;
