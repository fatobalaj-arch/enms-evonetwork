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

- Added `scripts/evo-private-control-guard.cjs`: CI check that scans browser-delivered files for server secret patterns and enforces that EVO CORE remains GET-only, read-only, and authenticates the bearer token before creating its service-role client.
- Added `npm run security:guard`.
- Added the security guard to the existing ENMS quality-gates workflow.
- No Supabase schema/data was changed. No Vercel settings were changed. No Production deployment was created. No changes were made to `main`.

## Remaining implementation gates

### A. Owner boundary
- Use the stable Auth user UUID in protected server-side configuration or a private registry; never trust email, display name, user metadata, or client-supplied role as the owner identity.
- Implement owner-only server-side authorization for security settings, account/role changes, destructive operations, contract/price/payroll changes, closeout finalization, and Production release.
- Add a recovery procedure requiring out-of-band owner verification.
- The owner secret/identity must be configured in Vercel by the account owner before any endpoint depends on it. Do not invent or commit secrets.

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
