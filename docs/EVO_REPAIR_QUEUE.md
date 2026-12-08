# EVO repair queue — 2026-12-08

This queue is subordinate to `docs/EVO_MASTER_PLAN.md`. It does not change the five fixed workstreams. The director performs final application acceptance testing. Items are ordered by risk, not by convenience.

## P0 — release and financial integrity blockers

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Closeout guard drift | Live `evo_project_closeout_guard` lacks same-contract, unmatched-row and unpriced/conflicting checks present in repository intent | Forward-only corrective migration staged at `20261208190000_restore_project_closeout_contract_guard.sql` | Review migration and approve a controlled Production migration; do not apply automatically |
| Legacy decimal contract mapping | Intervenimet source `LOT4-31.3` (€0.32/m) was resolved to item 31.1 (€0.16/m) by truncating the suffix | UI and closeout Edge Function changed to exact decimal item code; integer-only codes require one unique unit-matched candidate; regression guards added | Director-approved release, Edge Function deployment, closeout snapshot refresh and director acceptance |
| Migration history reconciliation | 230 live migration records; 93 repository migration files; 74 name matches and 19 repository migration names not found exactly | Compared migration names and inspected the two most relevant function bodies | Reconcile each of the 19 SQL files to live function/schema state; do not run migration push/repair before that |

## P1 — system security and CI reliability

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| GitHub Actions runner failure | Current-main job failed with runner_id 0 and no steps | Recorded as infrastructure-level failure, not a test failure | Owner/runner availability diagnosis; director tests remain separate |
| Payroll SECURITY DEFINER RPC warnings | Two authenticated-executable RPCs; both contain explicit `private.is_admin()` checks | Reviewed function definitions and grants; no blind revocation | Verify client usage and admin workflow before changing grants |
| Auth leaked-password protection | Supabase Auth setting disabled | Recorded as owner-level security setting | Project owner enables setting and confirms impact |
| Tables with RLS but no policies | 12 tables; direct anon/authenticated table grants absent | Confirmed no direct table privileges; likely service-role/RPC-only paths require inspection | Trace every caller and intended access before any policy/grant change |

## P2 — performance and policy review

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Multiple permissive policies | 5 Supabase performance findings | Captured exact tables/policy pairs; no policy changed | Review role/action semantics and realtime requirements before consolidation |
| Unused index candidates | 70 INFO findings | No index dropped; usage window may be incomplete | Review index definitions, query workload and statistics before removal |

## P3 — structural and visual completion

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Large browser client | `assets/app.js` ≈446 KB; `index.html` ≈236 KB | Documented module/API ownership | Incremental extraction plan; no broad rewrite |
| Visual/navigation audit | Source map exists; no browser acceptance performed | Module inventory documented | Review each role, route, menu, mobile layout and Albanian label |
| Workflow overlap | Multiple quality workflows have different branch filters | Recorded for focused workflow review | Consolidate only after confirming desired triggers and runner behavior |

## Explicitly not done

- No Production database writes or migrations.
- No Edge Function deployment.
- No Vercel Production deployment.
- No historical report, payroll, billing, contract or project data edits.
- No branch deletion or force reset.
- No automated acceptance tests executed on behalf of the director.
