# EVO PRIVATE CONTROL

Status: design and security baseline in progress. This branch is not Production.

## Non-negotiable invariants

1. Public app access is separate from privileged access. Workers may use the application, but only the owner/admin role may administer data.
2. Authorization is enforced in PostgreSQL RLS and server-side handlers, never only by hiding UI controls.
3. No automatic deployment to Production from this work. Production changes require explicit owner approval.
4. No automated repair may alter payroll, contracts, prices, submitted reports, project closeout records, or source evidence.
5. All privileged changes must be attributable and auditable; destructive actions require explicit confirmation and a recoverable backup.
6. Never expose Supabase service-role/secret keys to browser code, logs, or client-visible environment variables.
7. Fail closed: missing/invalid session, missing owner identity, policy uncertainty, or failed authorization means deny the operation.

## Initial live audit (read-only, 2026-12-08)

- Repository: `fatobalaj-arch/enms-evonetwork`, default branch `main`.
- Owner identity confirmed by the user and cross-checked read-only against Supabase: exactly one active `admin` profile exists and its Auth email matches the user's stated owner email. Do not store the email or Auth UUID in source control; bind the owner boundary using a protected server-side configuration/secret and verify it against the Auth UUID.
- Supabase project: `nuuwdhqifawprtdcghkz`.
- Vercel project: `evonetwork-production-final`.
- Public-schema tables inspected have RLS enabled.
- Supabase security advisor reports 12 public tables with RLS enabled and no policies. This is fail-closed for normal client roles, not evidence of public write access. Each table must be classified by intended access before any policy is added.
- Advisor reports two SECURITY DEFINER payroll RPC functions executable by authenticated users. Their current function bodies explicitly require `auth.uid()` and `private.is_admin()` before modifying payroll. Keep the guard; additionally review/restrict EXECUTE grants and test both admin and worker denial in a safe test environment.
- Advisor reports leaked-password protection disabled; enabling it requires checking the current Auth plan/settings and user impact.
- Vercel project protection flags (password, SSO, trusted IP) are disabled. This may be intentional because workers need the app. Do not enable global protection until worker access and public production login behavior are mapped.
- Existing `api/evo-core.js` uses a server-side service key only after validating the bearer token and active admin profile; the route is GET-only and read-only. Do not expose the service key or broaden this route into a write endpoint.

## Required implementation sequence

### A. Establish the owner boundary
- Confirmed: the user states they are the sole owner; a read-only Supabase query found exactly one active `admin` profile matching the supplied Auth email.
- Bind the owner identity using the stable Supabase Auth user UUID. Keep the email and UUID out of source control; store the UUID in protected server-side configuration or a private owner registry.
- Keep owner identity in server-side configuration or a private database setting not editable by ordinary admins/workers.
- Do not infer ownership from email, display name, user metadata, or a client-supplied role.
- Add a recovery procedure that requires out-of-band owner verification.

### B. Enforce privileged operations
- Inventory every public table, view, RPC, Edge Function, API route, Storage bucket, and GitHub/Vercel deployment path.
- Classify each table by worker/admin/owner access.
- Add or tighten RLS only after the intended workflow is confirmed; preserve fail-closed tables until classified.
- Ensure UPDATE policies include both USING and WITH CHECK.
- Restrict SECURITY DEFINER EXECUTE grants to the minimum required role; keep explicit authorization checks inside the function.
- Verify all views use security_invoker where appropriate and no service-role key reaches the browser.

### C. Protect code and deployment
- Require review/approval before merge to main and before Production deployment.
- Keep development changes in a separate branch and use Preview only for validation.
- Restrict GitHub collaborators and Vercel project members to the minimum necessary.
- Keep Production accessible to authorized workers; protect deployment/admin controls rather than indiscriminately password-locking the worker app.
- Maintain a known-good deployment and documented rollback procedure.

### D. Audit trail and safe recovery
- Record actor, action, target, timestamp, request/correlation ID, and before/after hashes for privileged changes; avoid storing secrets.
- Use append-only audit records where possible.
- Back up before schema or data changes and verify restore procedures.
- Require explicit owner approval for delete, role changes, contract/price changes, payroll changes, closeout finalization, security setting changes, and Production release.

## Verification gates

No Production release until all are true:
- Worker cannot read or modify another worker's private records.
- Worker cannot access payroll, contracts, price administration, owner settings, or audit administration.
- Non-owner admin cannot change owner identity or security boundary.
- Unauthenticated requests are denied by server/database.
- Privileged RPCs deny workers even when called directly through REST.
- Browser bundle and network responses contain no service-role/secret key.
- All RLS tables have a documented access classification; no policy is added just to silence an advisor.
- Preview regression checks pass and owner explicitly approves Production release.

## Cost constraint

Prefer existing GitHub, Supabase, and Vercel capabilities and the current plan limits. Do not create paid Supabase branches, paid compute, AI API usage, or new infrastructure without a separate cost check and explicit approval. Zero additional subscription cost is the target, not a promise that hosting usage is free.
