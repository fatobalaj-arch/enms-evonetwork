# EVO architecture and reliability audit — 2026-12-06

## Scope and safety boundary

This audit is based on the Production-aligned source branch `feat/evo-lightweight-contract-recognition`, reviewed through cleanup branch `cleanup/evo-source-consolidation-20261206`, and read-only inspection of the Supabase project referenced by the application.

- Application Supabase project: `nuuwdhqifawprtdcghkz` (`Enms-evonetwork`, ACTIVE_HEALTHY).
- `ENMS PRO` is a separate active project with a materially different migration history; it is not the project configured in `assets/app.js`.
- No Production deployment, database write, migration, user-data change, or schema change was performed as part of this audit.
- Cleanup PR #186 remains draft and unmerged. Do not merge or deploy until the open audit items are addressed and the owner explicitly authorizes release.

## Verified repository structure

The current application is a single-page JavaScript application with a large browser bundle:

- `index.html`: application shell, 13 inline style blocks, one versioned browser script reference (`/assets/app.js?v=78`).
- `assets/app.js`: approximately 459 KB; contains application boot, navigation, authentication integration, and many operational screens.
- `vendor/supabase.js`: local Supabase client bundle; keep until the fallback and version strategy are verified.
- `public-sw.js`: service worker/PWA cache and offline navigation behavior; keep and regression-test during any asset refactor.
- `api/`: serverless API handlers for workers, reports, installations, priority tasks, notices, GPON, intervention expenses, and push notifications.
- `supabase/migrations/`: chronological database history; must not be deleted or rewritten as a cleanup shortcut.
- `supabase/baselines/`: production schema and inventory snapshots; preserve as recovery/audit evidence.
- `supabase/functions/`: project closeout worker.
- `tests/`, `scripts/`, `.github/workflows/`, `docs/`, and `RECOVERY/`: quality checks, automation, operating documentation, and recovery records.

## High-priority findings

### 1. GPON submit and approval are not atomic at the API boundary — HIGH

The submit path inserts the report header, inserts report items in a separate request, and attempts a compensating header delete if item insertion fails. The submission event is then inserted separately and its error is ignored. This can leave missing audit events or an orphaned/partially cleaned submission if compensation fails.

The approval path updates each `evo_gpon_report_items` row in a loop, then updates the parent report status, then inserts an event. These are separate PostgREST requests, not one database transaction.

Consequences:
- If report-item insertion fails and the compensating report delete also fails, a report header may remain without its full item set.
- Submission can be reported successful even when the submitted event was not persisted.
- If an item update fails after earlier approval updates succeeded, the report can be left with a partially changed set of approved quantities/prices.
- The parent report update is not visibly guarded by a compare-and-set condition such as `status IN ('submitted','returned')`; concurrent administrators can race after the initial status read.
- The event insert result is not checked, so the API can report success even if the audit event was not stored.

The database trigger `evo_finalize_gpon_report_approval` fills approved quantity/price defaults when the report status changes to approved. It does not make the preceding multi-request API sequence atomic.

**Required direction:** move submission header+items+event into one narrowly scoped PostgreSQL RPC transaction. Separately, move validation, all approval item updates, status transition, event insertion, and billing-trigger side effects into one narrowly scoped PostgreSQL RPC transaction. The RPC must lock the report row, verify active admin identity, validate the complete item set, reject stale status, and return a stable result. The API should call only that RPC. Build and test this against an isolated test database before adding any Production migration.

### 2. GPON finalization is multi-step and race-prone — HIGH

The API reads report status and source items, inserts a finalization header, then inserts finalization lines. If line insertion fails it attempts to delete the header as compensation. That is not equivalent to one transaction; the compensating delete can itself fail, and concurrent submissions/finalizations can race between the initial reads and writes.

**Required direction:** move finalization into a transaction-scoped RPC that serializes on the project, verifies that all reports are approved, prevents new report submissions during the operation, builds the grouped snapshot, inserts header and lines, and returns the finalization identifier. Preserve the unique project constraint as a final defense. Make the operation idempotent and return a conflict for an already-finalized project.

### 3. Migration filename version collision — HIGH for future deploys

The repository contains two migration files with the same timestamp prefix:
- `20261107000200_evo_monthly_work_reset_archive.sql`
- `20261107000200_push_report_reminders.sql`

The live `Enms-evonetwork` migration history contains corresponding entries under distinct later versions `20261128174220` and `20261128174222`. This is evidence that the live database has a reconciled history, but the source tree still has a duplicate migration version prefix and must be reconciled before any future CLI migration deployment.

**Safety rule:** do not rename, delete, replay, or edit already-applied migrations. First reconcile the repository migration files, the live `supabase_migrations.schema_migrations` history, and the production baseline. Any correction must use a new migration created through the Supabase CLI workflow and tested on a separate database. No such correction has been applied.

### 4. Supabase linter warnings — MEDIUM

The live project's current Supabase issue scan reports:
- Leaked Password Protection disabled.
- 17 cases of multiple permissive SELECT policies, including Realtime-related policy pairs on EVO tables.

These findings need review, not blanket deletion. Realtime policies may be intentional and must be checked against the actual client subscription model. Do not weaken RLS, remove policies, or grant broader access just to silence warnings.

## Structural improvements recommended

1. **Modularize the browser application incrementally.** Extract one bounded feature at a time behind stable interfaces. Start with shared utilities/API client and one low-risk screen. Keep the existing entry point operational during transition; do not perform a wholesale rewrite.
2. **Separate styles from markup.** Move CSS into versioned local stylesheets only after visual regression checks for desktop and mobile. The login view and mobile navigation are critical regression areas.
3. **Establish a real package workflow.** `package.json` currently has no scripts and no lockfile is present in the repository tree. Add explicit `check`, `test`, and later `build` scripts only after defining deterministic commands; pin dependencies and commit the generated lockfile in a controlled dependency update.
4. **Consolidate GitHub Actions carefully.** There are six workflows, with overlapping stability and quality checks and inconsistent branch filters. Before removing or renaming any workflow, verify branch protection and required status-check names. Branch protection could not be verified during this audit.
5. **Keep server-side boundaries explicit.** Browser code must not receive service-role secrets. API routes must validate the bearer token with Supabase Auth, load the authoritative profile, enforce active status/role/ownership, and use atomic database operations for claims, approvals, and closeout.
6. **Add end-to-end coverage.** Current CI is static syntax/configuration/regression checking. It is not a substitute for admin/worker login, daily report, intervention, installation claim, GPON approval/finalization, finance, PWA cache, and mobile navigation tests.

## Preserve these components

Do not remove or casually rewrite:
- Supabase migrations and production baselines;
- API routes and their established request/response contracts;
- local Supabase SDK until fallback behavior is tested;
- service worker, manifest, and cache-version behavior;
- backup/recovery workflows and recovery documentation;
- contract snapshots, billing history, audit events, installation claims/history, and project closeout sources.

## Next safe implementation sequence

1. Finish read-only audit of reports, interventions, installation lifecycle, billing triggers, and closeout.
2. Design the GPON approval/finalization RPCs with explicit concurrency and rollback guarantees.
3. Establish an isolated Supabase test environment and test migration history before any schema change.
4. Add transaction and idempotency tests, plus API regression tests.
5. Consolidate CI only after branch-protection requirements are known.
6. Begin small, reversible frontend module extraction.
7. Run desktop/mobile end-to-end tests and a recovery rehearsal.
8. Only then prepare a reviewed Production release.

## Current status

- Cleanup PR #186: open, draft, unmerged.
- Latest PR checks on commit `54ef2838d4c56cbc288ac8cbd223e8dd83521bc4`: EVO stability checks PASS; EVO quality gate PASS; EVO stability tests PASS.
- No Production deployment or Supabase database changes were made by this audit.
- GPON atomic approval/finalization, migration source reconciliation, full E2E coverage, branch-protection verification, and recovery rehearsal remain open.
