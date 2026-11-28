# EVO — Batch Intervention Register (2026-11-28)

## Release policy
- Work is collected on `audit/evo-interventions-batch-20261128`.
- No production deployment or merge to `main` until the batch is reviewed and all available checks pass.
- Keep the approved production baseline and existing audit PRs #133/#134 intact.
- Preserve user data: no Supabase reset, destructive migration, or data cleanup without a verified backup and explicit review.

## Priority queue

### P0 — Stability / access / mobile
- [ ] Reproduce and fix initialization failures / blank screen; test normal, slow and failed CDN loading.
- [ ] Verify admin and worker login; prevent native form reload and session loss.
- [x] Remove the five scattered style tags and rebuild the header as one authoritative CSS section inside the single consolidated style block. Removed the legacy header redesign layer, obsolete duplicate-eagle override, and four selectors targeting the wrong DOM level. Added a regression guard; visual regression remains pending.
- [ ] Verify application navigation and mobile layout at narrow phone width and desktop.

### P0 — Field work
- [x] Interventions: list visibility, up to 10 items, red/open and green/closed states, comments, worker completion/report flow. Live task data verified.
- [ ] Add the requested worker **“Mbyll Ditën”** action with a persisted daily-close record and safe confirmation; exact button/flow is absent from current `assets/app.js`. Design and schema/API plan: `docs/operations/EVO-WORKER-DAY-CLOSE-DESIGN-2026-11-28.md`.
- [ ] Complete intervention event history: atomically record claim and completion, not only creation/release.
- [ ] Concurrent claim test: one intervention can be taken by only one worker.
- [x] Stage final installation Excel export and reset prechecks: completed sheet, uncompleted archive, materials/expenses and summary; UI/API require 140 completed, no claimed/in-progress rows and export acknowledgement.
- [x] Stage atomic reset RPC migration with fixed-order exclusive locks, 140-completed threshold, no active-work check, and export acknowledgement; API now passes the acknowledgement to the new RPC signature. Not applied to production; disposable-DB/concurrency tests remain required. Design: `docs/operations/EVO-INSTALLATION-RESET-ATOMICITY-2026-11-28.md`.
- [ ] Verify installations end-to-end: append-only publishing, no duplicate entries, unique client credentials, claim ownership, statuses, Excel download on Android/desktop and reset in a disposable database.

### P1 — Financial integrity / permissions
- [x] Confirm contract source count: 67 line items/48 main position numbers; active contract has 67 items/mappings. The 121 material catalog rows remain separate and are filtered from the contract catalog.
- [ ] Resolve 16 active-project positions without `contract_item_id`; candidate mapping audit is documented, no prices assigned by guess.
- [ ] Reconcile active contract price list against positions; flag missing prices rather than guessing.
- [ ] Enforce unique client username at DB/API level; read-only audit found no current username duplicates but no unique username index.
- [ ] Verify approved reports are counted once and calculations use contract prices.
- [ ] Verify workers cannot read prices, finance, or other workers' restricted data.
- [ ] Audit API authorization and RLS against admin/worker scenarios.

### P1 — Database / recovery
- [ ] Compare production migration history with repository migrations; no schema push/reset until reconciled.
- [ ] Restore a backup into an isolated Supabase project and verify tables, reports, installations, profiles and storage.
- [ ] Verify monthly backup workflow remains enabled and protected.

### P1 — PWA / deployment
- [ ] Verify Service Worker update/cache behavior on installed Android app.
- [ ] Confirm deployment workflow and branch protection; keep release blocked while quotas/checks are unresolved.
- [ ] Test clean deploy and rollback to approved baseline.

### P2 — Maintainability
- [ ] Modularize the large app entry file only after behavior tests are in place.
- [ ] Add lockfile and repeatable dependency installation.
- [ ] Add E2E coverage for login, reports, interventions, installations and financial privacy.

## Current verified starting point
- Batch branch starts at `851264e4cb2a36bbe3037e5b26169cbddb7b13aa` (current `main` at batch creation).
- Existing approved mobile header change is included in this starting point.
- Previous branch `evo-baseline-perfect-20261128` / commit `cbc956ec8395ae6de0346559ac0c88acd1a99eef` remains the recovery baseline.
- PR #133 and PR #134 remain separate and unmerged.

## Audit findings
- Migration recovery search: Library `DATABASE-STATE.md` confirms installation migration versions were applied by 2026-11-13; four exact installation SQL files were recovered from live `schema_migrations.statements`, restored and verified byte-for-byte. Of the 176 remaining applied versions without local SQL, 172 have stored SQL statements and 4 have no statement array.
- Local fragment validation: Node 22 `node --check` passed on the staged Excel-export function, report-table fallback, reset API guard block, and GPON duplicate-normalization fragment; the GPON duplicate-key behavior test passed for case/diacritic/whitespace aliases. This does not equal a full-file build or browser test. Full GitHub Actions jobs still fail before steps and the local repository clone was unavailable.
- GPON duplicate guard review: submission already canonicalizes known material aliases and rejects repeated positions, but the old duplicate key used `position_id`, allowing two different IDs with the same canonical name/unit. Staged fix keys on normalized canonical name + unit (diacritics removed, whitespace collapsed) and adds regression assertions. No GPON report data changed.
- GPON report audit: 7 approved reports across 2 projects/2 workers. All reported quantities match approved quantities. Non-contract items (KAPSE FLAT 1,505 pcs, FUNDORE 20 pcs, ADSS anchors 14 pcs, FLET anchors 39 pcs, primary splitter test 4 pcs) have no submitted/approved unit price and approved value €0; they are recorded as quantities/materials without separate contract billing. This matches the intended no-double-billing treatment.
- Contract mapping audit: source LOT4 workbook contains 67 line items and 48 main position numbers; production contract has 67 distinct item codes, all priced, and 67 one-to-one mappings with no null prices or duplicate mapping. Catalog categories are 67 construction/professional work rows and 121 material rows; the app filters the material category from the contract list. Across 5 active projects there are 49 active position rows, 33 linked and 16 unlinked. All 5 use the default contract; the 16 are legacy/manual positions with no source catalog ID or mapping. Detailed candidate mapping/review list: `docs/operations/EVO-ACTIVE-PROJECT-CONTRACT-MAPPING-AUDIT-2026-11-28.md`. No live mapping or price was changed.
- Finance reconciliation: 11 ordinary contract-linked approved report items have posted billing totaling €220.82; 6 unlinked material/non-contract items totaling €84.55 are not posted. Two intervention-sourced work-report billing rows totaling €4.20 are excluded from ordinary work-report finance by the UI and counted in intervention finance separately; no double count. The report list showed legacy `calculated_total=0`; staged UI fallback now displays contract-linked item snapshots only, without changing DB or billing.
- Reset race safety: live reset RPC deletes all installation history but does not itself check the 140-completed threshold or active work under a lock. Staged API prechecks reduce risk but can race with a new claim/import between check and RPC. A fixed-order exclusive-lock RPC change is documented; it is not applied, so reset is not release-safe until that migration is included and tested.
- Source readback at code checkpoint `54c75bd3e7d0e6eda0977a537f03566ab6b162fa`: exactly one opening/closing style tag, CSS brace/string/comment scan balanced, no legacy wrong-level header selectors, one clean header section; four workbook sheets and client/API reset guards are present. These are source checks, not browser/Node execution.
- Validation: the relevant Actions runs for code head `59f851ca91c849271930afc688be441ddd4dd440` and reruns ended `failure` before steps (`steps=null`); current documentation/regression-guard head has no associated workflow runs yet. Vercel status remains `build-rate-limit`. No CI or deployment pass is claimed.
- Installation reset is destructive by design: live RPC deletes installation events, entries/materials, installations and batches. The previous UI had no dedicated final Excel export and only told the admin to save an A4 report. Staged fix adds a 4-sheet Excel archive and requires an explicit acknowledgement; reset is now guarded in the client and API by 140 completed rows and zero claimed/in-progress rows. The RPC/data model still has no durable archive table; the Excel export is the current archive path. No live reset or data change was performed.
- Live intervention state (aggregate-only query): `evo_priority_tasks` has 6 rows, 4 active/unclaimed and 2 closed; no active claimed tasks. Legacy `evo_interventions` table is empty; current EVO board uses `evo_priority_tasks`. The UI renders up to 10, with open/red and closed/green states and a worker close/report form.
- Live claim/completion verification: `claim_evo_priority_task` uses conditional `UPDATE ... WHERE is_active=true AND claimed_by IS NULL`, then updates the unique `(task_id,worker_id)` row; `evo_complete_intervention_report` locks the task row, checks active worker/claim/project contract, and prevents a second work report by `source_intervention_task_id`. RPCs are service-role-only; direct anon/authenticated table grants are absent.
- Intervention audit trail gap: production event table has 3 events total (1 `created`, 2 `released`); claim and completion functions do not append events. Aggregate check also found 1 of 6 closed tasks with multiple completed worker-update rows; it is not active, and its release/reclaim history must be reviewed before any cleanup. No records were modified.
- “Mbyll Ditën” requirement is not implemented in the current app source; exact string/handler search returned no matches. `work_reports` has no day-level closure field, and the existing daily-open/status tables serve different purposes. Added a persisted close/reopen design at `docs/operations/EVO-WORKER-DAY-CLOSE-DESIGN-2026-11-28.md`; implementation is blocked on safe migration recovery, not just a cosmetic button.
- Live Supabase read-only permission audit: RLS is enabled on `evo_installations`, `evo_installation_batches`, `evo_installation_entries`, and `evo_installation_events`. `anon` has no table privileges on these tables; `authenticated` has no direct SELECT/INSERT/UPDATE/DELETE on installations, entries or events. Authenticated can SELECT batch metadata, filtered by admin or active-worker/published RLS policies. Entry/event tables have no direct policies/grants, so API service-role mediation is required.
- Installation RPC grant audit: claim/publish/update/release/reopen/reset/admin-edit functions are not executable by `anon` or `authenticated`; execute is granted to `service_role`. Privileged `SECURITY DEFINER` functions are postgres-owned with empty `search_path` and reference active-profile/role checks. This supports the API-mediated access model; full request/role integration tests remain pending.
- Read-only production username audit: 44 installation rows, 41 non-empty usernames, 0 duplicate username groups after `lower(btrim(username))`, 0 duplicate OTT username groups. One modem-code group repeats across 6 rows (5 extra); do not add a unique modem constraint. The production table has unique `identity_key` but no unique `username` index, and current identity fallback includes customer name, so username uniqueness is not DB-enforced. Detailed proposal: `docs/operations/EVO-USERNAME-UNIQUENESS-AUDIT-2026-11-28.md`. No live schema/data changed.
- Validation status for PR #135 head `737e2b4031b3a9b5bf0ca6425064ff3d51c7deec`: both GitHub Actions workflows ended `failure` and returned no step summaries; Vercel reports `build-rate-limit`. Therefore no CI or deployment validation is considered passed.
- Financial/privacy code review: authenticated workers receive column-level SELECT on report quantities/descriptions only; price and contract-link columns are withheld. Admin finance reads use a checked admin RPC/view, and approval guard rejects missing/non-unique contract mappings or mismatched contract prices/units. Live admin/worker RLS tests remain pending.
- Added regression guards in `scripts/check-regressions.cjs` requiring exactly one opening/closing `<style>` tag, one rebuilt header section, and no legacy header selectors or wrong-level selectors targeting `#app>.top.evo-global-header`.
- PWA code review: Service Worker uses a versioned shell cache, removes older `evo-shell-*` caches on activation, fetches same-origin assets network-first with cache fallback, and bypasses `/api/`. Offline navigation falls back to the cached shell or a clear reconnect screen. Installed Android update behavior still requires device testing.
- Backup workflow code review: monthly schedule is `00:15 UTC` on day 1; it exports PostgreSQL roles/schema/data, Auth user metadata, Storage buckets/objects, checksums, and a 90-day artifact, then emails the archive or Actions artifact link. Auth password hashes are not included. No backup run or restore test has been confirmed in this audit.
- Schema baseline workflow is a read-only production schema snapshot and local clean-schema/security check; it does not include application data and is not a substitute for the missing migration history.
- Startup code review: login form is guarded against native reload; Supabase SDK has two CDN sources, a 6.5-second timeout per source, and a 16-second startup failsafe. This is code inspection only; slow/offline browser testing remains pending.
- Intervention code review: dashboard shows up to 10 tasks; register separates waiting/in-progress/completed and retains comments/history. Claim calls a service-role-only RPC whose conditional `UPDATE ... claimed_by IS NULL` is atomic; API verifies JWT, active profile and worker role. Completion uses the atomic `evo_complete_intervention_report` RPC. Concurrent browser/database tests remain pending.
- Installation code review: batch additions deduplicate within a payload and use `upsert(... onConflict: identity_key, ignoreDuplicates: true)`; publish RPC locks the batch and only stamps rows with `published_at IS NULL`, so republishing does not replace prior rows. Runtime/import/export/reset tests remain pending.
- **Release blocker — migration history mismatch:** live Supabase metadata has 204 applied versions; repository has 83 migration files, 28 matching applied versions, and 176 applied versions without local SQL (172 with stored statements, 4 without). There are 55 repository files not in live history and one duplicate pending version (`20261107000200`). The older `migration-history.csv` is a 159-entry snapshot, not current. Four exact installation migration files were recovered and restored; the remaining applied SQL and pending files require reviewed recovery. Do not replay or push the chain until missing applied SQL, pending files, and the duplicate version are reconciled. No live database was changed.
- `index.html` now contains one CSS style tag. The original app/workspace/login CSS is retained; the legacy header-specific CSS block and obsolete duplicate-eagle/wrong-DOM overrides were removed. A single responsive header section was rebuilt for desktop, phones and <=390px. CSS braces/strings/comments are balanced by source scan; browser visual regression is still pending.
- `evo-icon.svg` was confirmed unreferenced in `index.html` and `manifest.json`; it was removed from this batch. `manifest.json` points to `/evo-icon-v2.svg`.

## Change log
- 2026-11-28: Rechecked PR #135 after CSS consolidation and style guard; confirmed exactly one opening and closing style tag. GitHub Actions jobs failed without step summaries and Vercel is build-rate-limited; no test/deploy pass claimed.
- 2026-11-28: Added regression assertions for a single CSS style tag, one authoritative header section, and no legacy header selector layers.
- 2026-11-28: Reviewed report-item column grants, checked admin finance RPC, and contract-mapping approval guard; live role/RLS tests remain pending.
- 2026-11-28: Reviewed Service Worker cache/update strategy, monthly backup workflow scope, and schema snapshot workflow. No backup/restore or installed-device test was run; backup workflow and production data remain untouched.
- 2026-11-28: Code-reviewed startup/authentication, intervention ownership/completion and installation append/deduplication paths; browser/database concurrency validation remains pending.
- 2026-11-28: Compared live Supabase migration metadata to repository: 204 applied versions, 83 files, 28 matches, 176 applied versions missing local SQL (172 with SQL statements, 4 without), 55 pending repository files, one duplicate pending version. Rebuilt `docs/operations/EVO-MISSING-MIGRATIONS-2026-11-28.md` from live metadata. Recovered four installation migration SQL files exactly and restored them to the branch; no SQL was applied to production. Full chain replay remains blocked; Supabase CLI/PostgreSQL/Docker are not installed in the working runtime, so no disposable replay was run.
- 2026-11-28: Ran aggregate-only production username audit; documented the missing DB username-ownership guarantee and the need to enforce uniqueness per distinct client identity (not blindly per installation row) in `docs/operations/EVO-USERNAME-UNIQUENESS-AUDIT-2026-11-28.md`. Proposal not applied; no live schema/data changed.
- 2026-11-28: Reconciled contract source workbook with production: 67 contract line items/48 main position numbers, 67 distinct contract items with non-null prices, 67 one-to-one mappings, 121 material rows separate. Audited 16 active-project positions without contract mapping and documented candidate/ambiguous matches; no price or mapping changed.
- 2026-11-28: Reconciled ordinary report billing vs intervention billing: €220.82 ordinary contract-linked items + €4.20 intervention rows; intervention-sourced work-report rows are filtered out of ordinary finance, so no double count. Added report-list fallback for legacy zero calculated_total using contract-linked snapshots only.
- 2026-11-28: Read-only GPON audit verified 7 approved reports across 2 projects/2 workers; approved quantities match submitted. Reinforcement/accessory items and splitter testing are quantity-only with no unit price/approved value, avoiding separate billing.
- 2026-11-28: Hardened GPON duplicate detection to reject canonical aliases by normalized name/unit instead of position ID; added regression guards for duplicate keys and correct Unicode/whitespace normalization.
- 2026-11-28: Read-only Supabase audit confirmed RLS enabled on installation tables, direct anon/authenticated table access restricted, and installation RPC execution limited to service_role. Privileged functions have empty search_path and active-profile/role checks; integration tests remain pending.
- 2026-11-28: Read-only intervention audit verified 6 priority tasks (4 active/unclaimed, 2 closed), atomic claim and duplicate-report guard. Found missing worker day-close action, incomplete claim/completion event logging, and one closed task with multiple completed update rows; documented for review without changing data.
- 2026-11-28: Staged admin Excel export (completed, uncompleted, materials/expenses, summary) and reset prechecks in `assets/app.js` and `api/installations.js`: 140 completed minimum, no claimed/in-progress rows, explicit export acknowledgement. Added regression guards. Subsequent audit found the destructive RPC must enforce these checks atomically; documented required lock change, not applied. No live reset/data change; browser tests pending.
- 2026-11-28: Re-read source and ran local Node 22 syntax checks on the newly changed fragments (Excel export, report fallback, reset API, GPON duplicate normalization); all fragments passed. The GPON duplicate-key behavior test also passed. Full application/API files, browser behavior and CI remain unvalidated; GitHub Actions fails before steps and Vercel build quota remains blocked.
- 2026-11-28: Removed the old header redesign CSS layer, duplicate-eagle pseudo-element override, and four selectors targeting the wrong DOM level. Rebuilt a single responsive header CSS section, retained the header HTML and unrelated app CSS, and guarded the cleanup in the regression script.
- 2026-11-28: Created batch branch and register.
- 2026-11-28: Consolidated the ENMS syntax/regression checks to avoid duplicate automatic run on `push` to `main`; manual `workflow_dispatch` remains.
- 2026-11-28: EVO quality gate now runs the full syntax/JSON/local-reference check, regression guards and whitespace check in one workflow. Monthly backup workflow is untouched.
- 2026-11-28: Removed the unreferenced duplicate `evo-icon.svg`; kept the active v2 icon.
- Validation pending: GitHub Actions checks and Vercel deployment are blocked by current account limits. No production merge/deploy performed.

- 2026-11-28: Staged `20261128180000_evo_installation_reset_atomic_safety.sql`; reset API now passes `p_export_ack=true`. The RPC itself rechecks the 140-completed threshold and active-work count under fixed-order exclusive locks, and the old two-argument function is dropped to prevent bypass. Source review only; no production migration or reset performed, disposable-DB/concurrency tests pending.
