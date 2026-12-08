# EVO MASTER PLAN — controlled completion

**Baseline:** `main` at `f8cd16e79fc5ed6c0f177738bbea644d01bb2ce5`  
**Work branch:** `evo-master-audit-20261208`  
**Created:** 2026-12-08  
**Release rule:** This branch is not Production. No deployment or Production database writes are authorized by this plan.

## Non-negotiable working rules

1. Keep these five workstreams fixed. Do not change their order or scope without the director's agreement.
2. Finish and record each repair before moving on. Do not silently skip unfinished items.
3. Every finding must include evidence, affected area, proposed repair, status, and verification method.
4. Preserve existing records, approved reports, contract prices, payroll history, and worker accounts.
5. Do not run user-facing acceptance tests on behalf of the director. The director performs final application testing.
6. Do not claim a repair is verified merely because code was changed. Record static/technical evidence separately from director acceptance.
7. Do not merge, deploy, migrate Production, or delete historical branches without explicit approval.

## Five fixed workstreams

### 1. Core structure and module relationships
Audit the module map, navigation ownership, shared data contracts, project/contract/report relationships, duplicated responsibilities, and cross-module dependencies. Establish one documented owner/source of truth for each business concept. Preserve existing business rules unless a specific defect and safe correction are documented.

### 2. Database structure and integrity
Reconcile repository migrations with the live migration history; inspect tables, columns, foreign keys, uniqueness, indexes, triggers, functions, grants, RLS and policies. Identify orphaned/duplicate records with read-only queries first. No destructive or financial data changes without an approved migration and rollback plan.

### 3. Application code and business logic
Audit browser code, API routes, shared libraries, Edge Functions, authentication/authorization, error handling, state persistence, and all business-critical calculations. Fix deterministic defects in isolated commits; add/maintain regression guards without changing the agreed business logic.

### 4. UI, design and navigation
Map every screen and route, verify menu-to-module links, role-based visibility, responsive behavior, Albanian labels, and consistent design tokens. Do not redesign already-approved areas without a concrete defect or director approval.

### 5. Release and version architecture
Keep `main` as the current Production baseline. Use a fresh work branch based on the exact `main` SHA for this audit. Preserve divergent historical branches; never merge them wholesale. Review diffs and migration drift before any release. Production remains untouched until explicit release approval.

## Progress register

The companion file `docs/EVO_AUDIT_BASELINE_2026-12-08.md` records the first read-only audit. Update it after every meaningful finding or repair. Mark work complete only with evidence.

## Completion definition

A workstream is complete only when its inventory is covered, findings are repaired or explicitly listed as blocked, changes are reviewed, and supporting technical evidence is recorded. Director acceptance testing remains a separate final gate.


## Current progress — 2026-12-08

| Fixed workstream | Status | Evidence already recorded | Next work |
|---|---|---|---|
| 1. Core structure and module relationships | OPEN — inventory started | `docs/EVO_MODULE_INVENTORY.md`; client/API/table ownership mapped | Trace the end-to-end flows and remove duplicate responsibility only where proven |
| 2. Database structure and integrity | OPEN — read-only baseline complete | 59 public tables, all RLS enabled; 59 PKs; 131 FKs; 230 live migration records; owner migration source restored; closeout guard correction staged | Reconcile all migration files against the live ledger; review policies/functions and the closeout correction |
| 3. Application code and business logic | OPEN — targeted corrections staged | Decimal LOT4 mapping corrected in UI/worker; DB-backed owner checks staged in eight API routes; regression guards updated | Review the full diff and continue API/business-flow audit; no tests executed |
| 4. UI, design and navigation | OPEN — source inventory only | Current client entry points and styles documented | Review every screen/role/menu and compare with approved EVO ONE design; no visual acceptance claimed |
| 5. Release and version architecture | OPEN — workspace isolated | One audit branch based on main; old branches preserved; no Production changes | Reconcile divergent PRs and migration history; prepare a reviewed release only after explicit approval |

**Current rule:** The director performs all final tests. Implementation work continues without waiting for those tests, but no test or release is claimed complete until the director confirms acceptance.
