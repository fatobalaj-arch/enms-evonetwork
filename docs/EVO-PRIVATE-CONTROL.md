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
- Two payroll RPCs are SECURITY DEFINER and executable by `authenticated`; their current bodies check `auth.uid()` and the active admin predicate before writes. Preserve these guards and test direct RPC denial for workers in a safe environment.
- The exposed `evo_reset_work_reports(text)` wrapper delegates to a private SECURITY DEFINER routine. The private routine checks `auth.uid()` against an active admin profile before archiving and deleting report rows. Keep this check intact; never call the reset in Production as a test.
- Other privileged SECURITY DEFINER routines are granted to `service_role` only in the inspected ACL output. Keep the service key server-side and audit every handler that invokes them.
- Existing `api/evo-core.js` is GET-only and read-only. It validates the bearer token with Supabase Auth before creating a service-role client, and checks the active admin profile.
- Security advisor findings include the twelve policy-less tables and disabled leaked-password protection. The latter needs Auth settings/plan review before changing it.
- Performance advisor also reports unused indexes and multiple permissive SELECT policies on five tables. These are performance warnings, not proof of an access bypass; consolidate only after measuring query behavior and preserving row visibility.
- Vercel production deployment protection is not globally enabled. Do not switch on a global login wall because field workers need normal app login. Protect deployment controls separately.
- Storage bucket inventory returned no rows.

## Changes made on this branch

- Added `lib/evo-owner-auth.cjs`: server-side owner check against `EVO_OWNER_USER_ID`, validating UUID format and using constant-time comparison. Missing/invalid configuration fails closed.
- Added owner checks to admin access in `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, `api/gpon/reports.js`, and `api/director-notices.js`. Worker requests remain on their existing worker paths.
- Configured `EVO_OWNER_USER_ID` as a sensitive Vercel environment variable for the security preview branch only. It is not configured for Production.
- Extended `scripts/evo-private-control-guard.cjs` to require the owner helper and owner checks in the protected API routes, scan browser files for server-secret patterns, and preserve EVO CORE's GET-only/read-only/auth-before-service-role invariants.
- Added `npm run security:guard` and wired it into the existing EVO quality-gate workflow. Removed the duplicate workflow introduced during the first pass.
- Added a dedicated SQL migration draft at `supabase/migrations/20261208160000_evo_private_owner_boundary.sql`: private owner registry, owner-aware admin predicate for direct RPC/RLS paths, owner-only report archive/reset, and hash-only audit triggers for payroll, salary settings, contracts, contract settings/items, and project contract changes. It is committed to this security branch only; it has NOT been applied to any database.
- No Production environment variable was changed. No Production deployment was created. No changes were made to `main`.

## Important remaining security boundary

The browser currently calls some privileged Supabase RPCs directly, including monthly payroll generation/saving, default-contract changes, and report reset. The existing payroll functions check the active admin role, but that is not yet the same as the verified owner identity. The API owner guard cannot protect direct RPC calls. A database-level owner registry and owner-aware SQL authorization migration are required before calling the owner lock complete. That migration is prepared only after its bootstrap and rollback behavior are designed; it has not been applied to Production.

## Verification status

- GitHub Actions reruns were requested, but the latest recorded workflow attempts still concluded failure. Inspect job logs to confirm whether the runner startup failure persists; do not report CI green until jobs actually execute.
- A Vercel Preview build was created for the security branch and its build logs reported “Build Completed” and “Deployment completed” for commit 7d96d9bf51073c2f6a99f39151ac9109ad3f8d59. A newer migration-hardening commit followed that deployment and requires a fresh Preview build.
- Do not describe the security branch as fully tested or the owner lock as complete until the database-level direct-RPC boundary and CI/Preview verification are complete.

## Remaining implementation gates

### A. Owner boundary
- The API uses the stable Auth user UUID in protected server-side configuration; the database uses the server-managed Auth app_metadata claim evo_owner=true plus the active admin profile. Never trust email, user_metadata, or client-supplied role as the owner identity.
- Implement owner-only server-side authorization for security settings, account/role changes, destructive operations, contract/price/payroll changes, closeout finalization, and Production release.
- Add a recovery procedure requiring out-of-band owner verification.
- The Preview branch has EVO_OWNER_USER_ID configured in Vercel. The matching Auth app_metadata claim evo_owner=true still requires a trusted Auth Admin update by the account owner; this integration did not perform that user update.

### B. Data and RPC authorization
- Map each of the twelve policy-less tables to the actual UI/API workflows before adding narrow RLS policies.
- Review every SECURITY DEFINER function and every service-role API call, including whether caller identity is derived from the verified JWT rather than a request-body UUID.
- Preserve existing payroll, reset, installation, and contract guards. Restrict EXECUTE grants to the smallest required role only after confirming all callers.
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
