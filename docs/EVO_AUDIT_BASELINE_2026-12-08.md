# EVO read-only audit baseline — 2026-12-08

**Baseline commit:** `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`  
**Audit branch:** `evo-master-audit-20261208`  
**Environment:** repository `fatobalaj-arch/enms-evonetwork`; Supabase project `nuuwdhqifawprtdcghkz`  
**Scope:** initial read-only inspection. No application tests, Production writes, migrations, deployments, or data repairs were performed.

## Status legend
- `OPEN`: audit or repair still required.
- `BLOCKED`: needs evidence/access/decision before safe repair.
- `DONE-TECHNICAL`: change made and supported by technical evidence; not director acceptance.
- `DIRECTOR-TEST`: technical work is ready for director's own application testing.

## Executive findings

1. Repository baseline is the current `main` commit above; tree contains 175 entries and 93 migration files under `supabase/migrations/`.
2. The live Supabase migration history query returned 230 records. This differs from the 93 migration files in the current repository tree and must be reconciled before any migration is applied. Do not assume all 230 records correspond to repository SQL files.
3. Live schema inventory returned 59 public tables; all were reported with RLS enabled.
4. A read-only privilege/policy query identified 12 public tables with zero RLS policies and no direct table privileges for either `anon` or `authenticated`. This is not automatically a vulnerability; inspect service-role/RPC access paths and intended access before changing anything.
5. No unvalidated constraints were returned by the live database query.
6. A current `main` GitHub Actions job for commit `f8cd16e...` completed as failure with `runner_id: 0`, no runner name, and an empty steps array. This run did not execute test steps, so it is not evidence of an application test failure or pass.
7. Existing branch `evo-closeout-workbench` is heavily divergent from current `main` (compare returned 73 commits ahead and 92 behind). Preserve it; do not merge wholesale. A new audit branch was created directly from current `main`.
8. The package scripts define core, intelligence, regression and syntax checks. They were inspected but deliberately not run; the director performs final tests.

## Workstream 1 — core structure and module relationships

**Status: OPEN**

### Evidence
- Repository tree: 175 entries, not truncated.
- Primary browser files include `assets/app.js`, `assets/evo-core-panel.js`, `assets/evo-report-intelligence.js`, and `assets/evo-one.css`.
- API folders include worker, report, installation, GPON, priority-task and intervention-expense routes.
- Existing architecture document describes EVO CORE as a deterministic, read-only health and repair-queue layer, not an autonomous source-code editor.
- Existing closeout workbench notes state that project closeout must use the project's assigned contract and that ambiguous report lines must not be auto-mapped.

### Required next work
- Build a complete route/screen/module inventory.
- Trace each core business flow: worker report → approved report → contract position → project finance/closeout; project → assigned contract → project positions; worker → team → payroll.
- Identify duplicate ownership and direct cross-module writes.
- Document source-of-truth tables and APIs for each business entity.
- Keep approved mapping and billing rules intact.

## Workstream 2 — database structure and integrity

**Status: OPEN**

### Evidence
- 59 public tables reported; RLS enabled on all.
- 12 tables had no policy rows and no direct anon/authenticated table privileges in the audit query:
  - `evo_daily_report_opens`
  - `evo_director_daily_report_status`
  - `evo_director_daily_reports`
  - `evo_installation_entries`
  - `evo_installation_events`
  - `evo_intervention_events`
  - `evo_interventions`
  - `evo_priority_task_events`
  - `positions`
  - `push_reminder_deliveries`
  - `push_reminder_runs`
  - `push_subscriptions`
- No unvalidated constraints returned.
- Live migration-history count: 230; repository migration files: 93.

### Required next work
- Export a complete table/column/constraint/index/trigger/function inventory.
- Compare exact migration version identifiers, not only counts.
- Inspect all SECURITY DEFINER functions, their search_path, grants, and authorization checks.
- Verify intended access paths for tables with no policies before deciding whether they should remain service-role/RPC-only.
- Inspect foreign-key coverage, uniqueness and duplicate business keys using read-only queries.
- No cleanup or schema mutation until the discrepancy is explained and rollback is defined.

## Workstream 3 — code and business logic

**Status: OPEN**

### Evidence
- `package.json` defines `check:syntax`, `test:core`, `test:intelligence`, `test:regressions`, `test`, and `audit:core`.
- Existing workflows include overlapping quality/syntax checks.
- One observed current-main Actions job had no runner and no executed steps; therefore the automation infrastructure needs diagnosis separately from code correctness.
- Live payroll functions inspected:
  - `evo_ensure_monthly_payroll(date)` is SECURITY DEFINER, checks `private.is_admin()`, and has no anon EXECUTE privilege; authenticated EXECUTE is granted.
  - `evo_save_monthly_payroll(...)` is SECURITY DEFINER, checks `private.is_admin()`, validates worker and non-negative amounts, limits deductions/payments, and updates future unpaid salary rows.
- Do not change salary or payroll semantics without a concrete defect and explicit approval.

### Required next work
- Inventory all API routes, shared modules and Edge Functions.
- Trace authorization from browser to API/RPC/database.
- Inspect write paths and error handling for reports, installations, interventions, materials, contracts and payroll.
- Review duplicate/overlapping workflow definitions and runner failure.
- Make only isolated deterministic repairs; leave acceptance testing to the director.

## Workstream 4 — UI, design and navigation

**Status: OPEN**

### Evidence
- Current main includes the shared app shell, EVO core panel, report intelligence script and shared stylesheet.
- No visual/browser acceptance test was performed in this audit.

### Required next work
- Inventory every route and role-specific screen.
- Verify each menu link, back path, empty/error/loading state and mobile layout.
- Check Albanian terminology and approved EVO design consistency.
- Avoid changing approved header/layout decisions without a demonstrated defect.

## Workstream 5 — release and version architecture

**Status: OPEN**

### Evidence
- Current `main` baseline: `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`.
- Historical `evo-closeout-workbench` branch diverges substantially from current main.
- New branch `evo-master-audit-20261208` was created from the exact main baseline. It is a work branch only.
- No Production deployment or database mutation was performed.

### Required next work
- Keep all new audit work on this branch until a reviewed PR is ready.
- Preserve divergent branches; cherry-pick only individually reviewed changes with understood dependencies.
- Reconcile migration history before preparing any migration.
- Diagnose GitHub Actions runner failures without conflating them with application test outcomes.
- No merge, deploy, Production migration or release until explicit approval.

## Outstanding blockers / director decisions

- Confirm only when needed: do not ask the director to repeat previously agreed business rules. Escalate only genuine ambiguity that cannot be resolved from repository history or official contract/source data.
- Production release approval remains a separate gate.
- Director acceptance testing is intentionally pending and must not be marked as complete by the implementation work.

## Audit log

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Read-only repository inventory | 175 tree entries; 93 migration files |
| 2026-12-08 | Read-only live database inventory | 59 public tables; RLS enabled on all |
| 2026-12-08 | Migration history comparison | 230 live history rows vs 93 repository migration files; reconciliation required |
| 2026-12-08 | Read-only policy/privilege inspection | 12 tables with no policy rows and no direct anon/authenticated table grants |
| 2026-12-08 | Constraint validation inspection | No unvalidated constraints returned |
| 2026-12-08 | GitHub Actions job inspection | One current-main job failed before any steps; runner_id 0 |
| 2026-12-08 | Release branch safety | New audit branch created from main; divergent workbench branch preserved |
