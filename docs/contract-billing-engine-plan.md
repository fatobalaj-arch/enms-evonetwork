# EVO — Contract Billing Engine

Status: implementation plan / audit baseline. Production branch `main` is not modified by this work branch.

## Goal
Use the contract assigned to each project as the single source of contractual prices. Approved work is matched to contract items and valued consistently across all project modules.

## Current database findings (2026-11-18)
- Active projects currently point to contract `b97a7973-c01f-41d0-a372-0d261b4022b3` (Telekom – LOT 4, Regjioni Ferizaj): Hani i Elezit – GPON, instalimet, Objektet banesore – Faza 3, and Zgjerimi GPON – Rahovica.
- `projects.contract_id` exists.
- Contract catalog: `evo_contracts`, `evo_contract_items`.
- Regular work reporting: `work_reports` + `work_report_items`. Report lines currently receive a price from `work_position_prices` via `set_report_item_unit_price()`, not directly from the project contract.
- Project position pricing: `project_positions` + `project_position_prices`; this is separate from regular work report pricing.
- GPON reporting uses separate tables `evo_gpon_reports` and `evo_gpon_expansion_records`.
- No rows found in `evo_project_closeout_mappings` at audit time.
- Current report data included 4 approved historical Rahovica reports (10 lines) and 3 approved installation reports (5 lines); Hani i Elezit and current GPON Rahovica had no regular work_reports rows at audit time.
- Existing trigger on `work_report_items` reads `work_position_prices`; it does not yet resolve the price through `projects.contract_id`.
- Project positions have a `contract_item_id` field and a trigger was added in the database for a limited set of matching cases. It does not implement the full cross-module engine.

## Required architecture
1. Resolve every work record to its project, contract, contract item, unit, quantity, and approval state.
2. Match by stable mapping first; fallback matching must compare normalized description, technical specification, fibre capacity/service type, and unit. Ambiguous or missing matches go to manual review; never guess.
3. Calculate billable value only when the source record reaches its approved/closed state.
4. Store a price snapshot and contract-item reference on each approved line so later contract changes do not rewrite historical values.
5. Enforce idempotency: one source record/line can be billed only once; edits/re-approvals update the same billing record rather than duplicate it.
6. Keep GPON expansion quantities distinct from ordinary work reports and installation/service counts; do not double-count data represented in two modules.
7. Expose project totals and director-wide totals, with breakdowns by project, contract item, date, unit, approval state, and source module.

## Modules to integrate
- Daily worker reports: `work_reports`, `work_report_items`.
- Installation completion/service records: inspect their authoritative source tables and completion transitions before wiring.
- GPON expansion reports: `evo_gpon_reports`, `evo_gpon_expansion_records`.
- Project contract positions: `project_positions`.
- Interventions and any other work modules: inspect authoritative tables and billable rules before integration.

## Safety and acceptance tests
- Never alter or delete historical reports during matching.
- Pending/rejected records contribute zero to approved financial totals.
- Approved records use the correct contract item and unit price.
- Re-approval or edit does not duplicate the financial amount.
- Closing an installation adds its contractual amount once; reopening reverses/adjusts it safely.
- A project assigned to another contract uses only that contract's catalog.
- Missing/ambiguous mappings are visible to the director and excluded from totals until resolved.
- Historical totals remain stable after a contract price update.
- RLS and role checks protect prices and financial totals from worker accounts.
- Verify each source module independently and then run cross-module reconciliation.

## Rollout
Implement and test on this feature branch and a non-production environment first. Do not deploy or change production UI until all module tests and reconciliation pass. Database migrations must be versioned in the repository before production rollout.


## Installation billing rule — confirmed by director (2026-11-18)
For every installation that transitions to `completed`, the billing engine must always post both contract items:
- Item `42.0`: 1 `konsumator` × 21.00 EUR.
- Item `43.0`: 1 `konsumator` × 18.90 EUR.
- Fixed total: **39.90 EUR per completed client installation**.
- Item `44.0` / drop cable is excluded from this installation billing rule. The company purchases drop cable itself; related stock/depot handling is recorded separately and is not charged again here.
- Do not add drop cable as an extra billable item. Do not bill either 42.0 or 43.0 more than once for the same installation.
- If an installation is reopened, its posted billing lines must be voided; if it is completed again, reactivate the same source lines without duplicating them. Keep the original price snapshot.

## Staged implementation (feature branch only)
- Added migration `supabase/migrations/20261118090000_installation_billing_42_43.sql`.
- It creates an idempotent central ledger `evo_billing_entries`, protected by RLS with admin-only reads and no direct worker access.
- It adds an after-status-change trigger on `evo_installations`: completion resolves project → contract → items 42.0 and 43.0, snapshots both prices, and posts exactly two lines; reopening voids the lines.
- The migration backfills already-completed installations once, with conflict protection.
- Live read-only verification before rollout: the `instalimet` project has 6 completed installations and its assigned contract has both required items with unit `konsumator`. The database schema migration has **not** been applied to production.
- Still required before production: test in a non-production database; verify close/reopen/reclose, idempotency, snapshot retention, admin-only visibility; then integrate the central ledger with project and director financial reports. No Vercel deployment has been made.


## Director finance overview integration (staged)
- Updated `assets/app.js` finance overview to read posted `evo_billing_entries` and include installation billing totals in the director-wide recognized realization.
- Added per-project installation billing column, and included installation billing in each project's known realization total.
- Added a separate KPI and summary line for completed-installation billing, explicitly identified as items 42.0 + 43.0, without drop.
- The finance page remains admin-only. Ledger RLS is admin-only for authenticated reads; service role performs the trigger/backfill writes.
- Static JavaScript syntax parse passed after the frontend change.
- Still not runtime-tested against a non-production Supabase database; the production database and Vercel deployment remain unchanged.
