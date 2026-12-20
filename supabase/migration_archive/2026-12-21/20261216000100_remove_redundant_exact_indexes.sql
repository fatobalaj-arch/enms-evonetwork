-- Remove exact duplicate non-unique indexes already covered by unique indexes.
-- These indexes have identical keys, order, opclasses, collations and predicates.
-- No table data, constraints, or unique guarantees are changed.
DROP INDEX IF EXISTS public.evo_contract_items_contract_idx;
DROP INDEX IF EXISTS public.evo_work_report_intelligence_report_idx;
