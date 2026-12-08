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


## Additional findings — database drift and closeout guard

### Migration reconciliation refined
- Current live Supabase migration history contains **230 entries**.
- The repository contains **93 migration files**.
- Normalizing the migration names (ignoring timestamp prefixes) matched **74 repository migration names** to live history; **19 repository migration files do not have an exact name match** in the live history. Some may have been superseded or applied under a different migration name, so this is a reconciliation queue, not proof that all 19 SQL files are unapplied.
- The Production snapshot CSV from 2026-12-06 contains 214 rows; the current live history has 16 later entries beyond that snapshot.
- No migration repair, migration push, or schema mutation was performed.

### Confirmed closeout guard gap
- Production has an active `BEFORE UPDATE OF status` trigger `evo_project_closeout_guard` on `public.projects`.
- The live function body checks open priority tasks, open installations, pending work/GPON reports, pending intervention-expense reports, and a current `ready` closeout snapshot.
- However, the live function body does **not** check that the snapshot contract equals the project's contract, does not require zero `unmatched` rows, and does not require zero `unpriced_or_conflicting` rows.
- Repository migration `20261202205000_strengthen_project_closeout_contract_guard.sql` contains those stricter checks, but its migration name is not present in current live history.
- A forward-only, idempotent corrective migration was added to this audit branch as `supabase/migrations/20261208190000_restore_project_closeout_contract_guard.sql`. It only replaces the guard function; it does not change project rows.
- **Not applied to Production.** It requires review and controlled migration approval before use.

### Migration-name mismatch that appears functionally present
- Repository migration `20261206194500_route_intervention_reports_to_selected_project.sql` does not appear by exact name in live history.
- The live `evo_complete_intervention_report` function nevertheless contains the intended rule that the intervention task remains in the dedicated `Intervenimet` project while the worker's completion report may be saved to the selected active project. This is a name/history mismatch, not a confirmed missing behavior.

### Additional database structure checks
- Public tables: 59; primary keys: 59; foreign keys: 131; valid indexes: 227.
- No public table without a primary key was found.
- A first FK-index scan flagged 10 nullable FK columns because it did not count partial indexes. Manual index-definition inspection found supporting indexes for the flagged nullable columns (including partial indexes on non-null values); no missing FK index is confirmed by this pass.
- Security advisors currently report:
  - 12 RLS-enabled tables with no policies. The direct privilege query found no direct `anon` or `authenticated` table privileges on those tables; review intended service-role/RPC access before changing them.
  - 2 authenticated-executable SECURITY DEFINER payroll RPCs. Both functions explicitly call `private.is_admin()`; do not revoke them blindly because the admin payroll workflow may depend on them.
  - Leaked-password protection is disabled in Supabase Auth; this is an owner-level setting, not a SQL migration.
- Performance advisors currently report 5 multiple-permissive-policy findings and 70 unused-index candidates. These are review items only: do not merge policies or drop indexes without validating access semantics and workload/statistics windows.

## Additional workstream 1/3/5 evidence — application structure

- `index.html` is approximately 236 KB and loads the main application script plus the report-intelligence and EVO CORE panel scripts.
- `assets/app.js` is approximately 446 KB and references 8 API route families: workers/manage, intervention-expenses, priority-tasks, installations, director-notices, gpon/reports, reports, and push/subscribe.
- `assets/evo-core-panel.js` calls the read-only `/api/evo-core` endpoint.
- Server routes read/write multiple related tables; the module-to-table inventory is recorded in `docs/EVO_MODULE_INVENTORY.md`.
- The current application is a large browser-side monolith with a thin set of shared CommonJS libraries; any modularization must be incremental and preserve existing endpoint URLs.
- Existing quality workflows overlap. The current `evo-quality.yml` and `evo-quality-gate.yml` have different branch filters. The observed GitHub Actions failure had no runner and no executed steps; the workflow configuration cannot be blamed for that infrastructure-level failure without further evidence.

## Audit log — continued

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Compare live migration history to repository filenames | 230 live records; 93 files; 74 name matches; 19 unmatched file names require semantic reconciliation |
| 2026-12-08 | Compare live closeout guard to repository guard migration | Confirmed missing contract/snapshot/unmatched/unpriced checks in live function |
| 2026-12-08 | Add corrective migration on audit branch | Forward-only SQL file added; not applied to Production |
| 2026-12-08 | Database key/index inventory | 59 PKs, 131 FKs, 227 valid indexes; no public table without PK |
| 2026-12-08 | Review FK index candidates | All 10 initially flagged nullable FK columns have supporting indexes, including partial indexes |
| 2026-12-08 | Review Supabase advisors | 12 RLS-no-policy tables, 2 admin-guarded payroll SECURITY DEFINER RPC warnings, Auth leaked-password setting disabled, 5 permissive-policy and 70 unused-index performance findings |
| 2026-12-08 | Application route inventory | 8 main API families + EVO CORE health endpoint documented |


## Confirmed legacy intervention decimal-code mapping defect

### Production evidence (read-only)
- The `Intervenimet` project's current closeout snapshot is `review_needed`, with `unmatched = 0` and `unpriced_or_conflicting = 1`.
- The conflicting row is `72-144 fije (31.3)`, source code `LOT4-31.3`, quantity **200 m**.
- Its historical intervention-finance line stores unit price **€0.32/m**.
- The closeout worker incorrectly resolves this source code to contract item **31.1** at **€0.16/m** because it truncates the decimal suffix and compares only `position_no = 31`.
- The project's assigned contract contains exact item **31.3** at **€0.32/m**, with the same unit. The correct exact match is therefore established by the source code and the official contract catalogue.
- The separate `Fundore – evidencë, pa pagesë` row (204 pieces) is correctly marked non-billable evidence and is excluded from the worker's `unpriced_or_conflicting` count. It is not the cause of the one remaining conflict.

### Staged correction on the audit branch
- Updated both `assets/app.js` and `supabase/functions/evo-project-closeout-worker/index.ts`.
- Decimal LOT4 codes now match the complete `evo_contract_items.item_code` (e.g. `31.3` → `31.3`), never the parent integer `position_no`.
- Integer-only legacy codes are resolved by `position_no` only if exactly one contract item matches the unit. If more than one candidate exists, the row remains unresolved instead of selecting the first result.
- Updated `scripts/check-regressions.cjs` to guard against decimal truncation and ambiguous integer matches.
- No historical intervention finance line, approved report, billing ledger entry, project snapshot, or Production function was changed.
- The live Edge Function remains at version 20 with the old mapping until an explicitly approved deployment. The staged source change has not been deployed or acceptance-tested.

### Director review queue
- After the corrected worker is deployed in an approved release, refresh the Intervenimet closeout snapshot and confirm that the 200 m line maps to 31.3 at €0.32/m.
- Do not edit the historical source line or finance ledger; the source snapshot already records €0.32/m.
- The director performs the final application test.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Trace Intervenimet closeout conflict to source finance line | Confirmed 31.3 source code/€0.32 incorrectly resolved to contract 31.1/€0.16 |
| 2026-12-08 | Check official contract catalogue | Exact item 31.3 exists at €0.32/m |
| 2026-12-08 | Correct UI and Edge Function mapping on audit branch | Exact decimal matching; ambiguous integer codes remain unresolved |
| 2026-12-08 | Add regression guards | Guard source updated; not executed |


## Branch and Production-source reconciliation — 2026-12-08

### PR #135 — migration recovery reference
- The open migration-reconciliation PR branch `audit/evo-interventions-batch-20261128` documents a read-only state of 211 applied migrations, 217 active migration files, and 6 pending release migrations as of 2026-11-28.
- It archives 21 exact duplicate pending SQL files and 27 superseded/review-required pending files, preserving the originals. It also restores the exact SQL for applied versions missing from its earlier branch.
- Its latest branch is heavily divergent from current `main` (162 commits ahead and 120 behind; compare returned 264 changed paths). It is a reference for reconciliation, not safe to merge wholesale.
- The 19 filename mismatches found against current `main` must be reconciled against this archive and the current 230-row live migration history. Do not treat all 19 as unapplied migrations and do not run `db push` or migration repair.

### PR #212 — owner boundary already applied to Production
- The open `security/evo-private-control-20261208` branch is 30 commits ahead of current `main` and changes 15 paths.
- Its migration file is named `20261208160000_evo_private_owner_boundary.sql`, while the live Supabase migration ledger records the applied migration name `evo_private_owner_boundary_20261208` under version **20261208150440**.
- Read-only live checks confirmed: one active admin profile, one row in `private.evo_owner_identity`, and `private.is_admin()` delegates to `private.is_evo_owner()`. The public `is_admin()` RPC is executable by authenticated users and not by anon.
- The exact migration SQL from PR #212 has been restored on this audit branch under its actual Production version: `supabase/migrations/20261208150440_evo_private_owner_boundary_20261208.sql`. Its content is byte-for-byte identical to the PR's migration file.
- PR #212's API helper uses a separate `EVO_OWNER_USER_ID` environment variable, which its documentation says is configured for Preview but not Production. This audit branch instead uses the already-applied database owner identity through the authenticated `public.is_admin()` RPC. No owner UUID or secret is copied into source.
- The API owner boundary has been staged in `lib/evo-owner-auth.cjs` and eight admin-capable routes: director notices, EVO CORE, GPON reports, installations, intervention expenses, priority tasks, daily reports, and worker management. Checks are conditional on the profile being admin; worker flows remain unchanged. RPC errors fail closed.
- These API changes are branch-only and not deployed. The live database owner migration remains as applied; this session did not modify it.

### Other open work that must not be merged blindly
- PR #208 (EVO ONE redesign) is based on an older `main` SHA and is currently reported as not mergeable. It changes `index.html`, `assets/app.js`, and adds a large stylesheet.
- PR #207 (HTML/CDN cache correction) is also based on an older `main` SHA and not mergeable.
- PRs #186 and #187 are based on `feat/evo-lightweight-contract-recognition`, not current `main`; they contain modularization and cleanup changes but are not direct mainline candidates.
- PR #134 changes overlapping quality workflows; PR #135 includes workflow edits as part of the migration recovery. Workflow changes need a single reviewed target, not parallel merges.
- Historical branches are preserved. The audit branch remains the only active workspace for this work cycle.

## Additional audit log

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Review open migration-reconciliation PR #135 | Found a detailed archive/recovery reference; branch too divergent for wholesale merge |
| 2026-12-08 | Verify live owner-boundary migration | One active admin, one private owner identity row, owner-aware `private.is_admin()` active |
| 2026-12-08 | Restore applied owner migration source | Exact SQL copied under live migration version 20261208150440 |
| 2026-12-08 | Review admin-capable service-role API routes | Found role-only checks that could bypass the DB owner boundary through service-role access |
| 2026-12-08 | Stage DB-backed owner checks | Shared helper plus eight API routes updated on audit branch; no Production deploy |
| 2026-12-08 | Review other open PRs | Identified UI, CDN, modularization and workflow changes based on older/divergent branches |


## Navigation and stale-shell audit — 2026-12-08

- `assets/app.js` is approximately 446 KB and contains 137 function declarations. No duplicate function declarations were found.
- Ten page comparison branches were found. Static `index.html` contains 49 IDs with no duplicate IDs.
- Navigation buttons cover dashboard, installations, reports, projects, interventions, positions, workers, finances, materials and EVO CORE. The EVO CORE button is intentionally intercepted by `assets/evo-core-panel.js` in the capture phase and rendered outside the main `render()` page switch.
- The legacy `gpon` route redirects to the ordinary projects page and opens the Rahovica project context. The landing-page allowlist previously omitted `gpon`, so a direct legacy `?page=gpon` URL fell back to the dashboard. The audit branch now includes `gpon` in the allowlist and adds a regression guard; this preserves the redirect behavior without restoring a separate GPON module.
- Main `vercel.json` already sent browser no-cache headers for the shell, but did not explicitly set CDN-specific cache controls. PR #207 also contained unrelated visual redesign changes in `index.html`; only its isolated cache-header correction was applied to this audit branch.
- Added `CDN-Cache-Control: no-store` and `Vercel-CDN-Cache-Control: no-store` to `/`, `/index.html`, `/public-sw.js`, and `/manifest.json`. Regression guards were added but not executed.
- No deployment was made. This reduces the risk of the CDN serving a stale shell but does not prove the live deployment has changed.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Static navigation/function inventory | 137 functions, no duplicate declarations, 49 unique static IDs |
| 2026-12-08 | Legacy GPON deep-link review | Allowlist corrected on audit branch to reach existing projects redirect |
| 2026-12-08 | CDN cache review | Explicit no-store CDN headers staged for shell, service worker and manifest |
| 2026-12-08 | Regression guard update | GPON compatibility and CDN cache guards added; not run |


## Cable-method classification audit — 2026-12-08

- The shared browser/server report parser already distinguishes:
  - pulled through a duct: `29.x`;
  - blown through a duct: `30.x`;
  - indoor/gallery laying: `31.x`;
  - aerial on poles: `32.0`.
- The parser had an ordering weakness: an input containing both an aerial keyword and a duct/gallery context could be classified as aerial before the other method was considered.
- A regression expectation also incorrectly treated the ambiguous phrase `ADSS 72f shtrirë` as aerial, despite the parser's own rule that ADSS without a stated method must be reviewed.
- The audit branch now rejects contradictory aerial + duct/gallery descriptions and maps to `32.0` only when aerial is explicit and no duct/gallery method is present.
- Updated regression cases now cover explicit aerial, pulled-through-duct, indoor-gallery, ambiguous method, and contradictory mixed-method descriptions.
- No report rows, quantities, prices or contract mappings in Production were changed. Tests were updated but not executed.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Review cable method parser and existing assertions | Found ambiguous ADSS test incorrectly expected aerial position 32.0 |
| 2026-12-08 | Tighten method precedence | Contradictory aerial + duct/gallery text now remains in manual review |
| 2026-12-08 | Update cable classification regression cases | Explicit 29.x/31.x/32.0 cases and ambiguity guards added; not executed |


## GPON implemented-material register — 2026-12-08

### Live data evidence
- Rahovica has a separate `evo_gpon_expansion_records` evidence register. It is explicitly documented in its migration as a non-financial GPON network expansion register, separate from ordinary material stock movements.
- Current Rahovica register contains 6 completed cable rows totaling **60,200 m**. The `FLET 12F` row is **38,215 m**, category `cable`, status `completed`, unit `m`.
- The same project currently has no rows in `evo_material_movements`; the GPON expansion register is therefore the current implemented-network evidence source, not a stock-consumption ledger.
- The project screen previously labelled the cable total `Metrazh kabllosh i raportuar`, which did not clearly distinguish installed/implemented cable from stock movements.
- The audit branch now labels this card `Material i implementuar – kabllo` and explicitly explains that it represents cable placed in the field and is separate from warehouse material movements.
- The GPON expansion register remains read-only from the current UI; no new insert/update workflow was added because source ownership and approval rules for these records must be reconciled before introducing a write path.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Read-only Rahovica GPON expansion inventory | 6 completed cable rows, 60,200 m total; FLET 12F = 38,215 m |
| 2026-12-08 | Compare with warehouse material movements | No Rahovica material-movement rows; expansion register remains separate |
| 2026-12-08 | Clarify UI label | Cable total labelled as implemented material on audit branch |


## Rahovica GPON report-to-implementation reconciliation — 2026-12-08

### Live evidence
- Rahovica has **5 approved GPON reports**. The consolidated report dated 2026-11-13 explicitly says it was compiled from existing MAS ORARI and WhatsApp evidence; its source notes state that source entries labelled Ferizaj are classified under Rahovica.
- Approved GPON report items contain **36,685 m of FLET 12F** across 14 rows.
- The separate completed implemented-network register contains **38,215 m of FLET 12F** in the director's final evidence batch dated 2026-11-17.
- Difference: **1,530 m** between approved GPON report items and the completed expansion register.
- `evo_gpon_finalizations` currently has no finalization record for Rahovica, despite the five approved reports.
- No Rahovica warehouse material-movement rows were found; the implemented-network register remains separate from stock consumption.
- The final evidence row's `source_excerpt` is null, so the extra 1,530 m cannot be traced from that row alone.

### Decision
- Do not overwrite either total, create a balancing row, or automatically sync approved reports into the implementation register.
- Keep the director's completed expansion register as its own evidence source and the approved report items as a separate source until the 1,530 m difference is reconciled against the original MAS ORARI/WhatsApp evidence.
- Treat GPON finalization as pending until that source reconciliation and the director's finalization decision are complete.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Inspect Rahovica approved GPON reports | 5 approved reports, including consolidated MAS ORARI/WhatsApp report |
| 2026-12-08 | Sum approved FLET 12F report items | 36,685 m across 14 rows |
| 2026-12-08 | Compare completed implementation register | 38,215 m FLET 12F; 1,530 m difference |
| 2026-12-08 | Inspect GPON finalizations | No Rahovica finalization rows |
| 2026-12-08 | Review source traceability | Final implementation row has no source excerpt; discrepancy left for director review |


## GPON source trace, FDB review and numbering audit

- The 71 Rahovica GPON report items all have `position_id`, but all 71 have `position_code IS NULL`. Fourteen have no `contract_item_id` and no approved unit price; these are non-billable equipment/material evidence lines, including KAPSE FLAT, Fundore and anchor devices.
- KAPSE FLAT totals **1,505 pieces** across 9 source rows. Its notes explicitly classify it as implemented anchoring/reinforcement equipment included in contract position 32.0 when tied to aerial laying, not a separately billed item.
- Fundore totals **20 pieces** across two source rows. Its notes similarly classify it as implemented equipment included in the relevant aerial contract price, not separately billed.
- The two categories are preserved separately in GPON report items. Do not merge KAPSE FLAT and Fundore into one item.
- FDB report items currently record counts and source notes but there is no dedicated FDB number/serial field in the GPON tables. The user-requested separate FDB numbering is therefore not fully represented by the current schema.
- One FDB row is a specific unresolved source item: **2 FDB**, source `MAS-ORARI-20261003-FDB2`, whose note says the source does not confirm installation and requires verification. Nevertheless, the containing report is approved and the row has approved quantity 2 at €2.10 each. Do not treat these two units as physically completed until the director confirms.
- Another source line for 3,330 m FLET 2F originally had source status `verify`, but its note records the director's later confirmation on 2026-11-15 that it is FLET 2F. This is not an unresolved blocker.
- A source reference may legitimately appear on multiple report items (e.g. one cable line and a separate anchor-equipment line). Therefore, deduplicating by source reference alone would delete valid evidence. A future idempotency key must include source reference plus item identity/unit.
- The GPON report-item schema has no first-class `source_ref` or item-level review status; source references and source verification state are currently embedded in `note`. This makes duplicate prevention and per-line approval weaker than the report-level approval flow.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Inspect Rahovica GPON report item linkage | 71 items have position_id; all position_code values are null; 14 non-billable lines have no contract item/price |
| 2026-12-08 | Review KAPSE FLAT and Fundore classifications | Separate categories and non-billable implemented-equipment notes are present |
| 2026-12-08 | Review FDB source evidence | One 2-unit FDB row is approved despite source note requiring physical verification |
| 2026-12-08 | Review FDB schema | No dedicated FDB number/serial field found |
| 2026-12-08 | Review source-reference duplication | One source ref spans different item categories; source-ref-only deduplication is unsafe |


## Project-to-contract structure audit — 2026-12-08

- All **4 active projects** currently have a non-null `contract_id`.
- All 4 point to the same active Telekom LOT 4 Ferizaj contract, which contains **67 distinct item codes** with no duplicate or missing item codes.
- `evo_contract_settings.default_contract_id` points to that same active contract.
- This confirms the current active-project linkage is consistent. No project contract links were changed.
- Earlier project requirements referred to 65 essential positions, while the current live contract contains 67 distinct codes. This is not a database duplicate; reconcile the 65-vs-67 expectation against the signed official workbook before removing or hiding any two positions.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Audit active project contract links | 4/4 active projects linked to the same active contract |
| 2026-12-08 | Audit contract item codes | 67 rows, 67 distinct codes, no missing codes or duplicate codes |
| 2026-12-08 | Check default contract setting | Default contract matches the active project contract |


## Billing ledger integrity audit — 2026-12-08

- Read-only inspection covered **145 billing entries** across the four active projects.
- Zero project/contract mismatches.
- Zero missing contract item references.
- Zero contract-item-to-contract mismatches.
- Zero arithmetic mismatches between quantity × unit price snapshot and line total.
- Zero posted entries without `posted_at`.
- Zero duplicate posted source keys.
- Seven entries with a price snapshot different from the current contract item price were all `void` installation entries for the historical combined `42.0+43.0` installation line (old snapshot €39.50; current contract item price €21.00). They are void, not posted, and their historical snapshots must remain preserved.
- No billing rows were edited.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Audit active-project billing ledger | 145 entries; all posted rows pass contract and arithmetic checks |
| 2026-12-08 | Check source-key duplication | No duplicate posted source keys |
| 2026-12-08 | Inspect historical price differences | 7 price differences are void installation rows; no posted price mismatch |


## Recent daily report mapping spot-check — 2026-12-08

- The active-project report dated 2026-12-07 from Arianiti contains three intelligence lines and all three are `resolved`:
  1. `200 m ADSS indoor 72F` → contract item `31.3` (gallery).
  2. `72` spliced fibers → contract item `41.0`.
  3. `1 ODF 72F` → contract item `33.2`.
- The report remains `pending`; no billing entry has been posted from it. This is the correct separation between mapping and approval.
- This confirms the recent Arianiti report's three lines are no longer unmatched in the live intelligence table. The separate parser correction in the audit branch tightens ambiguous/conflicting cable-method handling for future lines.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Inspect 2026-12-07 Arianiti report intelligence | 3/3 lines resolved; report remains pending; no billing posted |


## Asset cache-version integrity — 2026-12-08

- The service worker is network-first for same-origin assets and prunes older query-versioned copies for the same asset path.
- However, the modified browser files were still referenced by the old URLs `app.js?v=93` and `evo-report-intelligence.js?v=4`. Keeping the same URLs could allow a CDN/browser cache to serve the old bundle.
- The audit branch now bumps the references to `app.js?v=94` and `evo-report-intelligence.js?v=5`.
- Added regression guards for the versioned asset references.
- No service-worker code change was needed; its existing network-first/version-pruning behavior remains.
- Combined with the CDN no-store response headers for the shell, service worker and manifest, this addresses the known stale-shell path at source level. Live deployment verification remains pending.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Compare changed assets with index script URLs | Found old query versions still referenced |
| 2026-12-08 | Bump changed asset URLs | app.js v94; report intelligence v5 |
| 2026-12-08 | Add cache-version regression guards | Added; not executed |


## Vercel production alias and reminder schedule audit — 2026-12-08

### Deployment aliases
- Vercel project `evonetwork-production-final` has a latest READY production deployment from current `main` commit `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`.
- The current production alias set points to that one deployment: `enms-evonetwork.vercel.app`, `evonetwork.vercel.app`, and `evonetwork-production-final-evonetwork.vercel.app`.
- Three previous production deployments inspected have **zero aliases**. Their immutable deployment URLs remain in history, but they are not current production aliases.
- There are many deployment records in history (20 recent production records returned), but the alias inspection confirms one active production deployment target. No deployment was created or changed in this audit.

### Daily reminder delivery
- The current source config has two UTC cron slots (16:00 and 17:00) to cover winter/summer DST, with the API checking local `Europe/Belgrade` time and using a 19:00 local retry window.
- Supabase delivery records show daily successful reminders from 2026-11-25 through 2026-12-08. Recent runs delivered to 3 workers each day (2 on 2026-12-02).
- The actual `sent_at` timestamps for 2026-12-01 through 2026-12-08 are consistently around **17:24 UTC / 18:24 local**, not 18:00 local.
- The source has two cron slots and idempotent retry handling, but the observed delivery time is approximately 24 minutes later than the requested 18:00. The cause is not established from database records alone; do not shift the cron blindly.
- Reminder delivery is active and idempotent; exact-time accuracy remains open.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Inspect current Vercel production aliases | Three production domains point to one READY deployment from current main |
| 2026-12-08 | Inspect previous production deployment aliases | Three prior deployments have zero aliases |
| 2026-12-08 | Inspect reminder run history | Daily run records present; 3 workers received reminders on most recent days |
| 2026-12-08 | Compare reminder timestamps to requested time | Observed around 18:24 local; exact 18:00 timing remains unresolved |


## Daily push reminder delivery audit — 2026-12-08

- Vercel Production configuration contains two cron slots for `/api/push/send-reminders`: 16:00 UTC and 17:00 UTC. The handler converts to `Europe/Belgrade` and only sends at local 18:xx or 19:xx, so the winter 17:00 UTC slot is the 18:00 local delivery slot; the other slot is the alternate-DST/retry window.
- Supabase `cron.job` contains only the separate project-closeout job; the push reminder is scheduled by Vercel, not Supabase pg_cron.
- `push_reminder_runs` has a successful daily run record from 2026-11-29 through 2026-12-08, including today. Today's run was recorded at 17:24 UTC (18:24 Kosovo local time).
- Delivery ledger records 3 distinct workers/subscriptions on each of the last six dates checked (2026-12-03 through 2026-12-08); 2 on 2026-12-02.
- There are **8 active worker accounts**, but only **3 active workers currently have push subscriptions**. Therefore, the cron and delivery path are running, but the system cannot notify the other 5 workers until they register/enable push notifications on their devices.
- No reminder configuration or delivery data was changed during this audit.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Inspect Vercel cron schedule and reminder handler | 16:00 and 17:00 UTC slots; handler gates delivery at local 18:xx/19:xx |
| 2026-12-08 | Inspect daily run ledger | Daily run recorded through 2026-12-08 |
| 2026-12-08 | Compare active workers with push subscriptions | 8 active workers; 3 subscribed; 5 without push subscription |
| 2026-12-08 | Inspect delivery ledger | 3 worker deliveries per day for 2026-12-03–08 |


## Migration source/history reconciliation — 2026-12-08

A direct comparison was made between the live Supabase migration history and the repository migration directory:

- Live Supabase history: **230 migration records**.
- Repository `supabase/migrations/`: **93 SQL files**.
- Only **33** entries match by exact 14-digit migration version.
- **80** database records match a repository file by normalized migration name (ignoring timestamp prefixes/suffixes); this includes some version-renamed records.
- **12 repository migration files** have no normalized-name match in the live history:
  - `20261107000100_admin_only_work_position_prices.sql`
  - `20261109000200_remove_evo_ai_and_gps.sql`
  - `202611130001_evo_material_management.sql`
  - `20261114193000_grant_project_work_entries_authenticated.sql`
  - `20261114203000_grant_project_position_prices_authenticated.sql`
  - `20261114213000_gpon_indexes_and_project_rls_performance.sql`
  - `20261114214000_remove_unused_project_position_price_column_and_tighten_gpon_events.sql`
  - `20261114215000_seed_rahovica_gpon_position_catalog.sql`
  - `20261114223000_normalize_rahovica_gpon_anchor_positions.sql`
  - `20261122214500_grant_admin_closeout_report_reads.sql`
  - `20261202205000_strengthen_project_closeout_contract_guard.sql`
  - `20261206194500_route_intervention_reports_to_selected_project.sql`
- The remaining database-history names without a current source-file name match are not automatically classified as missing SQL: some may have been renamed, consolidated, or recorded under alternate timestamps. The source/history lineage is therefore incomplete and cannot be safely inferred from counts alone.
- **No migrations were applied, repaired, deleted, re-baselined, or replayed.** Production schema remains untouched by this comparison.

This is a release-blocking provenance issue: reconstruct an authoritative applied-migration manifest and archive exact historical SQL sources before any further Production schema change.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Compare live migration history with repository filenames | 230 DB records vs 93 SQL files |
| 2026-12-08 | Compare exact versions and normalized names | 33 exact-version matches; 80 normalized-name matches |
| 2026-12-08 | Identify repository files without normalized DB-name match | 12 files |
| 2026-12-08 | Production write action | None; migration history and schema left unchanged |


## GitHub Actions execution check — audit branch

After adding the audit branch to both quality workflow triggers, GitHub created both workflow runs for the branch. Both runs failed before any step executed:

- `EVO quality gates`: runner_id `0`, zero steps.
- `EVO quality gate`: runner_id `0`, zero steps.

This is runner allocation/startup failure, not an application test result. No test or syntax check actually ran. The workflow trigger wiring is now active for this branch; GitHub-hosted runner availability remains an external blocker. No application code was changed in response to this infrastructure failure.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Trigger both quality workflows on audit branch | Both runs created |
| 2026-12-08 | Inspect job metadata | runner_id 0; no steps in either job |
| 2026-12-08 | Classify outcome | Infrastructure startup failure; test outcome unknown |


## EVO CORE route audit and repair

- The admin navigation contained an EVO CORE entry and a dedicated panel script, but the application landing-page allow-list omitted `core`. A direct `?page=core` link therefore fell back to the dashboard.
- The main router also had no integration point to invoke the dedicated panel renderer during direct navigation.
- The audit branch now allows the `core` route, adds its page title, calls the dedicated renderer for direct/history navigation, and exposes a no-history renderer from the CORE panel so it does not push duplicate browser-history entries.
- The router redirects non-admin users to the dashboard if they attempt to open `core` directly.
- The main app and CORE panel asset URLs were bumped to `app.js?v=95` and `evo-core-panel.js?v=3`; regression guards were added.
- This is a source-level repair only. GitHub Actions currently cannot allocate a runner, and the user has not yet performed the functional navigation test.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Compare navigation entries with router allow-list | Found missing `core` route |
| 2026-12-08 | Repair direct route and panel invocation | Implemented on audit branch |
| 2026-12-08 | Restrict direct route by role | Non-admins redirected to dashboard |
| 2026-12-08 | Add regression checks and cache versions | Added; execution pending |


## Navigation consistency and latest CI confirmation

- All 10 visible navigation routes now have a renderer: 9 are handled by the main app router and EVO CORE uses its dedicated panel renderer.
- A regression guard now compares every `data-page` route in `index.html` with the main router and separately asserts the EVO CORE entry.
- The latest push triggered both quality workflows. Both again ended before any step executed: `runner_id=0`, `steps=0`. No syntax/test outcome is available yet.



## Production project-closeout guard mismatch — critical

Read-only inspection of the live `public.evo_project_closeout_guard()` and its enabled trigger on `public.projects` found that the function body is weaker than the repository's intended guard:

- The live function checks for open interventions, installations, pending work reports, pending GPON reports, pending intervention expenses, and a current closeout state with `status='ready'`, matching revisions and no error.
- It does **not** reject a project with `contract_id IS NULL`.
- It does **not** require `evo_project_closeout_state.contract_id = projects.contract_id`.
- It does **not** require snapshot summary counters `unmatched=0` and `unpriced_or_conflicting=0`.
- The trigger `evo_project_closeout_guard` is enabled as a BEFORE UPDATE OF status trigger.
- The staged migration `20261208190000_restore_project_closeout_contract_guard.sql` restores these missing checks and does not modify project rows.
- Current live state for the active project **Intervenimet** is `review_needed`, with `unpriced_or_conflicting=1`; it is currently not ready for closeout. Other active projects inspected show ready snapshots with zero unmatched and zero unpriced/conflicting lines.
- The staged migration is not recorded as applied in Production. No SQL was executed against Production.

This is a critical release blocker: keep the strict guard staged and do not close any project until the guard is restored through an approved, reconciled migration.

| Date | Action | Result |
|---|---|---|
| 2026-12-08 | Read live closeout guard definition | Found three missing checks |
| 2026-12-08 | Verify project status trigger | Enabled on `projects.status` updates |
| 2026-12-08 | Inspect current closeout snapshots | Intervenimet: review_needed, 1 unpriced/conflicting; other active snapshots ready/clean |
| 2026-12-08 | Production migration action | None; strict correction remains staged |



## Closeout decimal contract-code defect — root cause identified

The active Intervenimet project's one `unpriced_or_conflicting` line is a 200 m entry for catalogue position `LOT4-31.3` (72–144 fibres, €0.32/m). The live Edge Function v20 parses only the integer portion of `LOT4-31.3` (`31`) and selects a contract item by `position_no`; this resolves to position **31.1** (€0.16/m), not **31.3** (€0.32/m). The closeout snapshot consequently records a price conflict.
- Live catalogue mapping correctly maps the catalogue position to contract code 31.3 at €0.32/m.
- The live intervention finance line records 200 m at €0.32/m.
- The audit-branch Edge Function has been corrected to match the full decimal `item_code` exactly, with unit equality; the matching regression guard now rejects integer-only matching.
- No financial line, mapping, snapshot, or Production Edge Function was changed by this audit. The corrected Edge Function remains staged for a separately approved deployment.



## Release/source comparison update

Production remains on `main` commit `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`, matching the latest READY Vercel Production deployment. The active audit branch is 100 commits ahead, 0 behind, with 30 changed files. Treat it as a cumulative work branch; do not merge it wholesale. No Production write or deployment was performed.
