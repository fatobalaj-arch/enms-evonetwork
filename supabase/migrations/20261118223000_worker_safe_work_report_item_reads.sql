-- Keep worker access to their own report quantities while withholding unit prices.
-- Administrators read the complete rows through the explicitly admin-filtered view.
grant select (id, report_id, position_id, quantity, unit, description, created_at)
on table public.work_report_items to authenticated;

-- This view has an explicit active-admin predicate in its definition.
-- Run it with the view owner's privileges so the admin-only price column remains available
-- without granting direct SELECT on work_report_items.unit_price to authenticated users.
alter view public.evo_admin_work_report_items set (security_invoker = false);
