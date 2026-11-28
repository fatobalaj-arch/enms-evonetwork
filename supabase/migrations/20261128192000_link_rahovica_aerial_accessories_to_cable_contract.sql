-- Link Rahovica's aerial accessories to contract position 32.0 for qualification
-- and contract traceability. These are included accessories, not separately billed
-- per-piece items; report-item triggers keep their individual price snapshots NULL.
begin;

update public.project_positions pp
set contract_item_id = ci.id,
    updated_at = now()
from public.projects p,
     public.evo_contract_items ci
where pp.project_id = p.id
  and p.id = 'e047440d-f683-40c8-9922-662f6a185c93'::uuid
  and ci.contract_id = p.contract_id
  and ci.item_code = '32.0'
  and ci.unit = 'metër'
  and pp.is_active is true
  and pp.unit = 'copë'
  and upper(trim(pp.name)) in (
    'FUNDORE',
    'KAPSE FLAT',
    'PAJISJE ANKORUESE ADSS',
    'PAJISJE ANKORUESE PËR FLET'
  )
  and pp.contract_item_id is distinct from ci.id;

update public.evo_gpon_report_items i
set contract_item_id = pp.contract_item_id,
    unit_price = null,
    approved_unit_price = null
from public.evo_gpon_reports r,
     public.projects p,
     public.project_positions pp
where r.id = i.report_id
  and r.project_id = p.id
  and p.id = 'e047440d-f683-40c8-9922-662f6a185c93'::uuid
  and pp.project_id = p.id
  and pp.id = i.position_id
  and pp.contract_item_id is not null
  and i.unit = 'copë'
  and upper(trim(i.position_name)) in (
    'FUNDORE',
    'KAPSE FLAT',
    'PAJISJE ANKORUESE ADSS',
    'PAJISJE ANKORUESE PËR FLET'
  )
  and (
    i.contract_item_id is distinct from pp.contract_item_id
    or i.unit_price is not null
    or i.approved_unit_price is not null
  );

commit;
