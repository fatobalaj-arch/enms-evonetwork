# EVO PRIVATE CONTROL

Status: implementation baseline in progress on the dedicated security branch. This branch is not Production.

## Non-negotiable invariants

1. Public app access is separate from privileged access. Workers may use the application, but only the owner/admin role may administer data.
2. Authorization is enforced in PostgreSQL RLS and server-side handlers, never only by hiding UI controls.
3. No automatic deployment to Production from this work. Production changes require explicit owner approval.
4. No automated repair may alter payroll, contracts, prices, submitted reports, project closeout records, or source evidence.
5. All privileged changes must be attributable and auditable; destructive actions require explicit confirmation and a recoverable backup.
6. Never expose Supabase service-role/secret keys to browser code, logs, or client-visible environment variables.
7. Fail closed: missing/invalid session, missing owner identity, policy uncertainty, or failed authorization means deny the operation.

## Verified live audit (read-only, 2026-12-08)

- Repository: `fatobalaj-arch/enms-evonetwork`, default branch `main`.
- Owner identity confirmed by the user and cross-checked read-only against Supabase: exactly one active `admin` profile matches the owner's stated Auth account. Do not store the email or Auth UUID in source control; the owner boundary must use a protected server-side identity value.
- Supabase project: `nuuwdhqifawprtdcghkz`.
- Public tables inspected have RLS enabled.
- Twelve public tables have RLS enabled and no policies: `evo_daily_report_opens`, `evo_director_daily_report_status`, `evo_director_daily_reports`, `evo_installation_entries`, `evo_installation_events`, `evo_intervention_events`, `evo_interventions`, `evo_priority_task_events`, `positions`, `push_reminder_deliveries`, `push_reminder_runs`, and `push_subscriptions`. They currently fail closed for ordinary client roles; do not add blanket policies. Their intended workflows must be mapped to the API handlers before enabling client access.
- Read-only privilege checks confirm those twelve tables grant no SELECT/INSERT/UPDATE/DELETE to `anon` or `authenticated`; `service_role` has server-side access. The table-by-table route mapping and keep-closed decisions are recorded in `docs/EVO-RLS-TABLE-ACCESS-MAP.md`. No table grants or RLS policies were changed in this audit.
- Two public payroll RPCs are SECURITY DEFINER and executable by `authenticated`; both call the owner-aware `private.is_admin()` predicate before writes. Preserve these guards and test direct RPC denial for workers in a safe environment.
- The public `evo_reset_work_reports(text)` invoker wrapper delegates to a private SECURITY DEFINER routine. The private routine checks `auth.uid()` through the owner-aware `private.is_admin()` predicate before archiving and deleting report rows. Keep this check intact; never call the reset in Production as a test.
- Beyond the ten authenticated-executable functions in the inventory, the remaining SECURITY DEFINER routines have narrower grants, including service-role-only functions. No SECURITY DEFINER function in the inspected public/private schemas is executable by `anon`.
- A full read-only SECURITY DEFINER inventory found 67 functions across `public` and `private`, none executable by `anon`; ten are executable by `authenticated` at the PostgreSQL privilege layer. Their bodies and caller scopes are mapped in `docs/EVO-PRIVILEGED-ACCESS-MAP.md`. The private schema's PostgREST exposure still needs confirmation.
- Existing `api/evo-core.js` is GET-only and read-only. It validates the bearer token with Supabase Auth before creating a service-role client, and checks the active admin profile.
- Security advisor findings include the twelve policy-less tables and disabled leaked-password protection. The latter needs Auth settings/plan review before changing it.
- Performance advisor also reports unused indexes and multiple permissive SELECT policies on five tables. These are performance warnings, not proof of an access bypass; consolidate only after measuring query behavior and preserving row visibility.
- Vercel production deployment protection is not globally enabled. Do not switch on a global login wall because field workers need normal app login. Protect deployment controls separately.
- Storage bucket inventory returned no rows.

## Changes made on this branch

- Added `lib/evo-owner-auth.cjs`: server-side owner check against `EVO_OWNER_USER_ID`, validating UUID format and using constant-time comparison. Missing/invalid configuration fails closed.
- Added owner checks to admin access in `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, `api/gpon/reports.js`, and `api/director-notices.js`. Worker requests remain on their existing worker paths.
- Added an owner check to the interactive path of `supabase/functions/evo-project-closeout-worker/index.ts`: it forwards the caller JWT through a user-scoped client and calls public `is_admin()` before any privileged refresh; the Vault-backed cron-token path remains separate. This Edge Function change is source-only on the security branch and is not deployed to Production.
- Configured `EVO_OWNER_USER_ID` as a sensitive Vercel environment variable for the security preview branch only. It is not configured for Production.
- Extended `scripts/evo-private-control-guard.cjs` to require the owner helper and owner checks in the protected API routes, scan browser files for server-secret patterns, and preserve EVO CORE's GET-only/read-only/auth-before-service-role invariants.
- Added `npm run security:guard` and wired it into the existing EVO quality-gate workflow. Removed the duplicate workflow introduced during the first pass.
- Added a dedicated SQL migration at `supabase/migrations/20261208150440_evo_private_owner_boundary_20261208.sql`: it bootstraps a private owner registry only when exactly one active admin exists, fails closed if the owner is ambiguous or conflicts with an existing owner, then enforces that identity in the shared admin predicate used by direct RPC/RLS paths. It also owner-gates report archive/reset and adds hash-only audit triggers for payroll, salary settings, contracts, contract settings/items, and project contract changes. It was applied to Supabase Production as migration `evo_private_owner_boundary_20261208` after confirming exactly one active admin; read-only verification confirmed the stored owner matches the previously verified owner account, the owner-aware admin predicate is active, and all six audit triggers exist.
- Added `docs/EVO-RLS-TABLE-ACCESS-MAP.md` and `docs/EVO-PRIVILEGED-ACCESS-MAP.md` to record the twelve intentionally service-role-only tables and the Production SECURITY DEFINER/service-role caller inventory.
- Added `docs/RAHOVICA-QUANTITY-RECONCILIATION-2026-12-08.md` documenting the FLET 12F 1,530 m shortfall, the FLET 2F source conflict, and FDB/Fundore/Spajsim coverage differences. This is read-only; no Production data rows were changed.
- Added `docs/EVO-PUSH-DELIVERY-AUDIT-2026-12-08.md`: confirms 3/8 active workers have Push subscriptions, 5 need to enable them, daily deliveries are reaching the subscribed workers, and Vercel Hobby's ±59-minute cron window explains the observed 18:24 local delivery. No Production data rows were changed.
- No Production environment variable was changed and no Production deployment was created. The Supabase Production database migration was applied as explicitly requested in the current phase. No changes were made to `main`.

## Important remaining security boundary

The database-level owner boundary is already applied in Production under migration version `20261208150440`. Read-only verification confirms exactly one owner-registry row matching the sole active admin. `private.is_admin()` is an owner-aware SECURITY DEFINER predicate; the public `is_admin()` and report-reset RPC are SECURITY INVOKER wrappers that delegate to private functions. The `private` schema grants USAGE to `authenticated` and `service_role`, not `anon`; anon cannot execute the public wrappers. The two monthly payroll SECURITY DEFINER RPCs also call `private.is_admin()`, so their database authorization is owner-aware. Remaining work is to verify the Preview API's `EVO_OWNER_USER_ID` guard with an authenticated session, audit all remaining privileged RPCs/service-role routes, and restore a working CI runner. Production application code has not yet received the new server-side API owner checks. The active Production closeout Edge Function (version 20, `verify_jwt=false`) still has the earlier interactive admin-role-only check; the security branch now adds the owner check, but that Edge Function patch has not been deployed.

## Verification status

- GitHub Actions attempts for the latest security-branch commit still fail before any job steps execute (`steps: null`); the guard script, syntax checks, Deno type-check, and regression tests have not executed. CI is not green.
- I manually reproduced the static guard's source assertions against 17 current branch files: no browser-secret patterns, all eight API owner-call checks present, migration wrappers/grants correct, closeout owner/cron checks present, and EVO CORE GET-only/read-only/auth-before-service-role checks passed. This source review is not a substitute for running the guard script or CI.
- Vercel Preview build for branch commit `7c27b179e3350e6aa236e2aaaa343bf3402df957` reached READY. This verifies the Vercel application build only; Vercel Preview does not deploy the Supabase Edge Function. Build READY is not proof of browser behavior or authenticated authorization.
- Do not describe the security branch as fully tested or the owner lock as complete until the CI runner is operational and authenticated Preview API checks have passed.

## Remaining implementation gates

### A. Owner boundary
- The Production database already has the immutable owner registry seeded from the sole active admin and checks that identity plus active admin status. The matching migration source is tracked at the already-applied version `20261208150440`; do not add or apply a second owner-boundary migration. The API uses the stable Auth user UUID in protected server-side configuration. Never trust user_metadata or client-supplied role as the owner identity.
- Deploy the branch's owner check for the interactive closeout Edge Function only after CI and explicit approval; Production version 20 still has the older admin-role-only interactive path. Continue owner-only authorization for security settings, account/role changes, destructive operations, contract/price/payroll changes, closeout finalization, and Production release.
- Add a recovery procedure requiring out-of-band owner verification.
- The Preview branch has a sensitive EVO_OWNER_USER_ID environment variable configured. Its value is not exposed by the Vercel integration's secret-read response, so the API owner guard still requires a successful authenticated Preview check.

### B. Data and RPC authorization
- Keep the twelve policy-less tables service-role-only according to `docs/EVO-RLS-TABLE-ACCESS-MAP.md`; only reconsider a table after a concrete direct-client workflow, row-level policy design, and worker-isolation tests exist.
- Use `docs/EVO-PRIVILEGED-ACCESS-MAP.md` as the inventory for SECURITY DEFINER functions and service-role entry points. Confirm private-schema API exposure and run worker/owner denial tests before changing any grants.
- Preserve existing payroll, reset, installation, and contract guards. Both monthly payroll SECURITY DEFINER RPCs call `private.is_admin()` and remain executable by `authenticated`; Supabase flags them for review. Keep the owner predicate intact and test worker denial in a safe environment before changing their grants or moving the RPCs.
- Review views for `security_invoker`, triggers, storage policies, and table grants.
- Add append-only audit records for owner/privileged actions; ensure ordinary workers cannot insert, update, or delete audit records.

### C. Code and deployment control
- Require owner approval before merging to `main` and before Production deployment.
- Restrict GitHub collaborators and Vercel project members to the minimum necessary.
- Keep worker access to the Production app working; protect deployment/admin controls rather than the worker login.
- Keep a known-good deployment and a documented rollback procedure.

### D. Recovery and verification
- Back up before schema/data changes and verify restore procedures.
- Verify worker-to-worker isolation, worker denial for payroll/contracts/prices, unauthenticated denial, direct RPC denial, absence of browser secrets, and audit integrity in Preview or a safe test environment.
- No Production release until all classifications and security checks are complete and the owner explicitly approves.

## Cost constraint

Prefer existing GitHub, Supabase, and Vercel capabilities and current plan limits. Do not create paid Supabase branches, paid compute, AI API usage, or new infrastructure without a separate cost check and explicit approval. Zero additional subscription cost is the target, not a promise that hosting usage is free.


## Status reconciliation — 2026-12-09 (main and Production)

This dated section supersedes earlier statements in this document that the owner-guard application code exists only on a security branch or has not reached Production. The current `main` commit audited for this record is `252020172ccecb789b33a2086a39c94ad206966e` (`EVO ONE mobile title and dock spacing`). Source search on that exact repository branch confirms the owner helper `lib/evo-owner-auth.cjs` and its use in these API handlers: `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, `api/gpon/reports.js`, and `api/director-notices.js`. The helper uses server-side `EVO_OWNER_USER_ID`; no owner UUID or email is recorded here.

Vercel Production environment inventory confirms a sensitive `EVO_OWNER_USER_ID` variable is configured for the Production target. Secret values were not requested or exposed during this audit. The Production app deployment for the audited main commit is READY and targets `main`.

### Current verification limits

- Supabase Production read-only audit: 59/59 public tables have RLS enabled; 12 tables remain RLS-enabled with no direct policies; no identical duplicate policies were found.
- Security Advisor: the two monthly payroll SECURITY DEFINER RPCs remain authenticated-executable but explicitly call `private.is_admin()`; preserve those guards. Leaked-password protection is reported disabled and requires an Auth configuration decision.
- Performance Advisor: five tables have multiple permissive SELECT policies; retain distinct admin/worker/realtime predicates until their OR semantics are reviewed and tested. Seventy unused-index advisories are not grounds for deletion without workload evidence.
- CI attempts failed before job steps started. No claim is made that regression, browser, authenticated worker/admin, or Deno tests ran successfully in this audit.
- Production READY confirms deployment state, not complete UI or end-to-end correctness. Manual login and module tests remain an explicit release gate for the owner.
- The interactive closeout Edge Function's Production version and authorization behavior must be checked independently before claiming that its owner-boundary change is deployed. Do not infer Edge Function deployment from the Vercel app deployment.

No payroll, salary, contract, price, report, project-closeout, or other business data was changed in this documentation update. No RLS policy or database grant was changed.
