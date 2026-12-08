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


## P0 — owner boundary alignment

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Production owner migration source missing from main | Live ledger records `evo_private_owner_boundary_20261208` at 20261208150440; open PR #212 used filename version 20261208160000 | Exact SQL restored under the actual applied version on audit branch | Review repository history alignment before release; do not rerun the already-applied migration |
| Service-role API owner bypass | Admin-capable API routes used only `profiles.role='admin'` before service-role operations, while RLS owner checks are bypassed by service-role | Added DB-backed owner RPC helper and guards to 8 API route families; workers remain unaffected | Review diff and deploy only after explicit release approval; director performs acceptance tests |

## Migration reconciliation note

PR #135 contains a detailed 2026-11-28 migration archive with 211 applied versions, 217 active files and 6 pending migrations. Its branch is 162 commits ahead and 120 behind current main, so it is not a merge candidate as-is. Use its archived SQL and reconciliation evidence to classify the 19 current-main filename mismatches against today's 230-row live ledger. Do not assume they are all missing or pending migrations.


## P1 — stale application shell and navigation compatibility

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| CDN may serve an older shell | Existing browser no-cache headers did not explicitly set CDN/Vercel-CDN cache controls | Added explicit no-store headers for `/`, `/index.html`, `/public-sw.js`, and `/manifest.json`; added regression guards | Approved Vercel release and verify response headers in the live deployment |
| Legacy GPON deep link | Existing render route redirects to projects, but landing allowlist omitted `gpon` | Added `gpon` to allowlist and a regression guard | Director acceptance after approved release |



## P3 — incremental modularization

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Main client monolith | `assets/app.js` ≈446 KB and `index.html` ≈236 KB; 137 app functions with no duplicate function declarations | Created `docs/EVO_MODULARIZATION_PLAN.md`; mapped client/API/database owners | Trace global state and duplicate business helpers, then extract one pure helper/feature at a time; director acceptance before deleting old paths |
| Existing modularization PR | PR #187 is based on a feature branch and overlaps current intelligence/normalization modules | Preserved as reference only | Reconcile individual modules against current main; no wholesale cherry-pick |


## P0 — contract cable classification integrity

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Ambiguous/contradictory ADSS installation method | Existing parser tests incorrectly expected ambiguous `ADSS 72f shtrirë` to resolve as aerial; parser also prioritized aerial when duct/gallery terms were present | Parser now requires explicit unambiguous method; regression cases cover aerial 32.0, pulled duct 29.x, blown duct 30.x, gallery 31.x, and ambiguous/conflicting descriptions | Director runs final report scenarios after approved release; any historical approved report correction remains separate and audited |



## P1 — GPON implemented-material clarity

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Implemented cable vs warehouse consumption unclear in UI | Rahovica has 60,200 m in the separate completed GPON expansion register, including FLET 12F 38,215 m; no warehouse material movements exist for that project | Renamed the GPON cable summary to `Material i implementuar – kabllo` and clarified it is placed in the field, separate from stock movements | Review the source/approval workflow before adding a write path for the expansion register |



## P0 — Rahovica GPON quantity reconciliation

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| FLET 12F approved reports vs implemented register differ | 5 approved GPON reports contain 36,685 m FLET 12F; completed implementation register contains 38,215 m; difference 1,530 m | Both source totals preserved; no balancing entry or automatic sync created | Director/source reconciliation against original MAS ORARI/WhatsApp evidence; then decide finalization |
| GPON finalization not recorded | No row in `evo_gpon_finalizations` for Rahovica despite 5 approved reports | Recorded as pending, not treated as completed | Complete only after quantity reconciliation and director approval |
| Final implementation source trace incomplete | The FLET 12F final register row has no `source_excerpt` | No source data fabricated | Locate original evidence for the extra 1,530 m |



## P0 — GPON item-level evidence and FDB control

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Two FDBs approved without confirmed installation | Source `MAS-ORARI-20261003-FDB2` says installation is unconfirmed and requires verification; report is approved with quantity 2 and €2.10 unit price | Left unchanged; not included in any new finalization | Director confirms whether the two FDBs were physically installed; if not, use audited correction rather than deleting source |
| GPON item-level verification is not first-class | Source status is embedded in note; report-level approval sets approved quantities across lines | Recorded as schema/workflow gap | Add item-level review status and approval override with event history before further GPON finalization |
| FDB separate numbering not represented | GPON tables have FDB category and quantity but no FDB number/serial field | No guessed numbering added | Director confirms numbering convention and source of FDB IDs |

## P1 — GPON source-reference idempotency

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Source reference is stored inside free-text note | One WhatsApp reference legitimately appears on both a cable line and its anchor-equipment line; source-ref-only uniqueness would be unsafe | No rows deduplicated; preserved all separate item categories | Design first-class source reference + item identity key, then backfill only after parsing and duplicate review |
| Position code absent on historical GPON report items | All 71 Rahovica items have `position_code IS NULL`, while `position_id` is populated | Existing position links preserved | Backfill stable codes from project positions only after validating all mappings and preserving material/equipment exceptions |



## P2 — contract catalogue count confirmation

| Item | Evidence | Current action | Remaining gate |
|---|---|---|---|
| Expected 65 essential positions vs 67 live contract item codes | All 67 codes are unique; no duplicate or missing code. Four active projects and default contract use the same active Telekom LOT 4 contract | No positions deleted or hidden | Compare the 67 rows with the signed official workbook and confirm whether 2 are additional contractual lines or should be excluded from the 65-position working view |



## Billing ledger — no repair currently required

The 145 active-project billing entries passed project-contract, contract-item, arithmetic and posted-timestamp checks. No duplicate posted source keys were found. Seven historical price-snapshot differences belong only to void installation entries; preserve them as void history and do not reactivate or rewrite them.


## P1 — changed browser asset URLs

The service worker is network-first and prunes old query versions, but the changed `app.js` and report-intelligence bundles were still referenced with their previous query strings. The audit branch bumps them to v94 and v5 and adds regression guards. Live verification requires the approved Vercel deployment.


## P1 — exact reminder timing

The daily reminder is active and idempotent, but database delivery records from 2026-12-01 through 2026-12-08 show delivery around 18:24 local, not 18:00. The current Vercel cron has two UTC slots for DST and a local-time retry gate. Do not adjust the schedule based on a presumed fixed 24-minute delay; establish actual Vercel invocation timing first, then correct it.


## P1 — push reminder coverage for all active workers

| Item | Evidence | Current state | Remaining action |
|---|---|---|---|
| 5 active workers do not receive push reminders | 8 active worker accounts; only 3 have push subscriptions; delivery ledger shows 3 distinct recipients/day | Vercel cron and delivery handler are operating; no code/config change needed for the current 3 subscriptions | Workers must enable/register push notifications on their own devices; verify subscription count rises to cover all 8 |



## P0 — production migration provenance reconciliation

Production records 230 applied migrations, while the repository contains 93 SQL migration files. Only 33 match by exact version; 80 records match by normalized name; 12 repository files have no normalized-name match. The remaining historical records may be renamed/consolidated and cannot be safely classified by filename alone. No Production migration was applied or replayed. Before any schema release, recover/archive historical SQL and create an authoritative version-to-source manifest.


## P0 — CI runner provisioning

Both quality workflows now trigger on the audit branch, but GitHub reports runner_id 0 and zero executed steps for each. This is not a code/test failure and does not provide a passing result. Keep the change set unmerged until GitHub Actions can allocate a runner and the workflows complete; do not bypass the gates.


## P1 — EVO CORE deep-link routing

The admin navigation exposed EVO CORE, but the landing-page allow-list omitted it and the main router did not invoke the dedicated panel renderer for direct URLs. The audit branch now supports direct/history navigation, keeps the panel's own history handling from duplicating entries, and redirects non-admin users to the dashboard. Regression checks and asset version bumps are included. Functional test remains with the director.


## Navigation route consistency — source repair complete

All 10 visible navigation routes now have a corresponding renderer (9 in the main app and EVO CORE in its dedicated panel). A regression guard checks this relationship. Functional test remains with the director.

## CI runner remains blocked

The latest push triggered both quality workflows; both again failed with runner_id 0 and zero steps. No tests ran. Do not merge or publish until the runner starts and the checks complete.


## P0 — restore strict project-closeout guard

The live enabled trigger function omits three protections present in the intended guard: reject missing project contract, require closeout snapshot contract_id to equal the project's assigned contract, and require snapshot counters unmatched=0 and unpriced_or_conflicting=0. A corrective migration is staged at `20261208190000_restore_project_closeout_contract_guard.sql`; it has not been applied to Production. The active Intervenimet project currently has a review_needed snapshot with one unpriced/conflicting line and must not be closed. Reconcile the migration ledger/source first, then apply only with explicit Production approval.


## P0 — closeout worker truncates decimal LOT4 contract codes

The live Edge Function v20 reduces `LOT4-31.3` to integer position `31` and resolves contract position 31.1 instead of 31.3. This creates a false €0.16 vs €0.32 conflict for the 200 m intervention line and leaves the Intervenimet closeout snapshot in `review_needed`. The audit branch fixes this by matching the complete decimal `item_code` and unit, and a regression guard prevents integer-only matching. Do not edit the historic finance line or manually force the snapshot; deploy the corrected Edge Function only after migration/source reconciliation and explicit release approval, then refresh the snapshot and review the result.


## P0 — audit branch integration gate

The audit workspace is 100 commits ahead of `main` and changes 30 files. Production remains on `main` and the latest READY deployment matches its SHA. Review every changed file and reconcile the live migration history before integration. Do not merge the cumulative branch wholesale or deploy it as-is.
