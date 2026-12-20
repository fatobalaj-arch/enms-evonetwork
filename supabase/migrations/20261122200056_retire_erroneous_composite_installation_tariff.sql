
-- Retire the erroneous composite installation tariff while preserving ledger audit history.
-- Restore contract position 42.0 to its original standalone LOT 4 scope and tariff.
update public.evo_contract_items
set description = 'Ndërtimi i rrjetit në brendshëm në ndërtesat/shtëpitë e përfunduara, nga kutia degëzuese në kooridor të kateve të objekteve banesore/muri i jashtëm (nëse është shtëpi apo biznes) deri në prizë duke përshi spllajsimet në kuti degëzuese dhe prize. Duhet të bëhet shtrirja e kabllos optike me 2 fije nga kutia degëzuese, me tërheqje deri te priza, në gypat ekzistues apo kanaleta ekzistuese. Këtu përfshihet furnizimi i kabllos, prizës, kanaletave apo materialeve tjera të nevojshme. Nëse gypat ose kanaletet janë të zëna me kabllo tjera, duhet të hiqen kabllot ekzistuese dhe të futet kabllo optike. Në rast nevoje duhet të bëhen edhe punët tjera sipas kërkesës së klientëve si: vendosja e kanaletave, shpimi i mureve, riparimi i vrimave, heqja dhe vendosja e llajsneve, dhe punë tjera të ngjashme. Me kërkesë të klientit duhet të vendosen edhe kabllot tjera që janë heqë përkohësisht (psh kabllot koaksiale, UTP...) të cilat duhet të blihen. Vëmendje: Ky pozicion përfshin punët dhe materialet.',
    unit_price = 21.00
where item_code = '42.0'
  and unit = 'konsumator'
  and contract_id = 'b97a7973-c01f-41d0-a372-0d261b4022b3';

-- Remove composite installation postings from active finance; retain void ledger rows for audit.
update public.evo_billing_entries
set billing_status = 'void',
    voided_at = coalesce(voided_at, now())
where source_module = 'installation'
  and source_line_key = '42.0+43.0'
  and billing_status = 'posted';

-- Prevent future installations from recreating the retired composite billing line.
drop trigger if exists trg_evo_sync_installation_billing on public.evo_installations;
drop function if exists public.evo_sync_installation_billing();

-- Mark the affected project's closeout snapshot stale so it is recalculated without the retired tariff.
update public.evo_project_closeout_state s
set status = 'pending',
    updated_at = now()
where s.project_id in (
  select distinct b.project_id
  from public.evo_installation_batches b
  join public.evo_installations i on i.batch_id = b.id
  where i.status = 'completed'
);
