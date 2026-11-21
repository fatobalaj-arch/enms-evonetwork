-- Restore the original contract items and bill one completed installation
-- through its two official contract components (42.0 + 43.0).
-- Historical voided billing rows preserve the source values: 42.0 = EUR 21.00,
-- 43.0 = EUR 18.90. Their sum is EUR 39.90 per completed installation.
begin;

do $migration$
declare
  v_count integer;
  v_contract_id uuid;
  v_price43 numeric;
begin
  select count(*) into v_count
    from public.evo_contract_items
   where item_code = '42.0' and unit = 'konsumator'
     and unit_price = 39.50;
  if v_count <> 1 then
    raise exception 'Expected exactly one overwritten 42.0 contract item at EUR 39.50; found %.', v_count;
  end if;

  select contract_id into v_contract_id
    from public.evo_contract_items
   where item_code = '42.0' and unit = 'konsumator'
     and unit_price = 39.50;

  select unit_price into v_price43
    from public.evo_contract_items
   where contract_id = v_contract_id
     and item_code = '43.0' and unit = 'konsumator';
  if not found or v_price43 <> 18.90 then
    raise exception 'The original 43.0 tariff is not EUR 18.90; refusing to change installation billing.';
  end if;

  update public.evo_contract_items
     set description = 'Ndërtimi i rrjetit në brendshëm në ndërtesat/shtëpitë e përfunduara, nga kutia degëzuese në kooridor të kateve të objekteve banesore/muri i jashtëm (nëse është shtëpi apo biznes) deri në prizë duke përshi spllajsimet në kuti degëzuese dhe prize. Duhet të bëhet shtrirja e kabllos optike me 2 fije nga kutia degëzuese, me tërheqje deri te priza, në gypat ekzistues apo kanaleta ekzistuese. Këtu përfshihet furnizimi i kabllos, prizës, kanaletave apo materialeve tjera të nevojshme. Nëse gypat ose kanaletet janë të zëna me kabllo tjera, duhet të hiqen kabllot ekzistuese dhe të futet kabllo optike. Në rast nevoje duhet të bëhen edhe punët tjera sipas kërkesës së klientëve si: vendosja e kanaletave, shpimi i mureve, riparimi i vrimave, heqja dhe vendosja e llajsneve, dhe punë tjera të ngjashme. Me kërkesë të klientit duhet të vendosen edhe kabllot tjera që janë heqë përkohësisht (psh kabllot koaksiale, UTP...) të cilat duhet të blihen. Vëmendje: Ky pozicion përfshin punët dhe materialet.',
         unit_price = 21.00
   where contract_id = v_contract_id
     and item_code = '42.0'
     and unit = 'konsumator';
end;
$migration$;

create or replace function public.evo_sync_installation_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_contract_id uuid;
  v_item42 public.evo_contract_items%rowtype;
  v_item43 public.evo_contract_items%rowtype;
begin
  if tg_op = 'UPDATE' and old.status = 'completed' and new.status <> 'completed' then
    update public.evo_billing_entries
       set billing_status = 'void', voided_at = now()
     where source_module = 'installation'
       and source_record_id = new.id
       and billing_status = 'posted';
    return new;
  end if;

  if new.status <> 'completed' or (tg_op = 'UPDATE' and old.status = 'completed') then
    return new;
  end if;

  select b.project_id, p.contract_id
    into v_project_id, v_contract_id
    from public.evo_installation_batches b
    join public.projects p on p.id = b.project_id
   where b.id = new.batch_id;

  if v_project_id is null or v_contract_id is null then
    raise exception 'Faturimi nuk u krijua: projekti ose kontrata e instalimit mungon.';
  end if;

  select * into v_item42
    from public.evo_contract_items
   where contract_id = v_contract_id and item_code = '42.0'
     and unit = 'konsumator';
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni 42.0 mungon në kontratën e projektit.';
  end if;

  select * into v_item43
    from public.evo_contract_items
   where contract_id = v_contract_id and item_code = '43.0'
     and unit = 'konsumator';
  if not found then
    raise exception 'Faturimi nuk u krijua: pozicioni 43.0 mungon në kontratën e projektit.';
  end if;

  if round(v_item42.unit_price + v_item43.unit_price, 2) <> 39.90 then
    raise exception 'Faturimi i instalimit kërkon tarifat zyrtare 42.0 + 43.0 = EUR 39.90; u gjet EUR %.',
      round(v_item42.unit_price + v_item43.unit_price, 2);
  end if;

  insert into public.evo_billing_entries
    (source_module, source_record_id, source_line_key, project_id, contract_id,
     contract_item_id, item_code, description_snapshot, unit_snapshot,
     quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
  values
    ('installation', new.id, '42.0', v_project_id, v_contract_id,
     v_item42.id, v_item42.item_code, v_item42.description, v_item42.unit,
     1, v_item42.unit_price, 'posted', now(), null),
    ('installation', new.id, '43.0', v_project_id, v_contract_id,
     v_item43.id, v_item43.item_code, v_item43.description, v_item43.unit,
     1, v_item43.unit_price, 'posted', now(), null)
  on conflict (source_module, source_record_id, source_line_key)
  do update set
    project_id = excluded.project_id,
    contract_id = excluded.contract_id,
    contract_item_id = excluded.contract_item_id,
    item_code = excluded.item_code,
    description_snapshot = excluded.description_snapshot,
    unit_snapshot = excluded.unit_snapshot,
    quantity = 1,
    unit_price_snapshot = excluded.unit_price_snapshot,
    billing_status = 'posted',
    posted_at = now(),
    voided_at = null;

  return new;
end;
$$;

-- Preserve the incorrect combined EUR 39.50 postings for audit, then restore
-- the two official contract-position entries for every completed installation.
update public.evo_billing_entries
   set billing_status = 'void', voided_at = coalesce(voided_at, now())
 where source_module = 'installation'
   and source_line_key = '42.0+43.0'
   and billing_status = 'posted';

insert into public.evo_billing_entries
  (source_module, source_record_id, source_line_key, project_id, contract_id,
   contract_item_id, item_code, description_snapshot, unit_snapshot,
   quantity, unit_price_snapshot, billing_status, posted_at, voided_at)
select
  'installation', i.id, ci.item_code, p.id, p.contract_id,
  ci.id, ci.item_code, ci.description, ci.unit, 1, ci.unit_price, 'posted', now(), null
from public.evo_installations i
join public.evo_installation_batches b on b.id = i.batch_id
join public.projects p on p.id = b.project_id
join public.evo_contract_items ci
  on ci.contract_id = p.contract_id
 and ci.item_code in ('42.0','43.0')
 and ci.unit = 'konsumator'
where i.status = 'completed'
on conflict (source_module, source_record_id, source_line_key)
do update set
  project_id = excluded.project_id,
  contract_id = excluded.contract_id,
  contract_item_id = excluded.contract_item_id,
  item_code = excluded.item_code,
  description_snapshot = excluded.description_snapshot,
  unit_snapshot = excluded.unit_snapshot,
  quantity = 1,
  unit_price_snapshot = excluded.unit_price_snapshot,
  billing_status = 'posted',
  posted_at = now(),
  voided_at = null;

commit;
