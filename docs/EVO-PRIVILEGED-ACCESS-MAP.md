# EVO privileged RPC and service-role access map
Date: 2026-12-08
Project: `nuuwdhqifawprtdcghkz`

## Database function inventory (read-only)

Production inventory found 67 SECURITY DEFINER functions across `public` and `private`: 58 in `public`, 9 in `private`. None is executable by `anon`. Ten are executable by `authenticated` at the PostgreSQL privilege layer (eight private functions and two public payroll RPCs). The private schema's PostgREST exposure was not verified; do not assume private functions are reachable through the Data API solely because PostgreSQL EXECUTE is granted.

### Authenticated-executable functions reviewed

| Function | Caller scope / check | Decision |
|---|---|---|
| `private.is_evo_owner()` | Compares `auth.uid()` to the single private owner registry row and requires an active admin profile. | Keep private; owner predicate. |
| `private.is_admin()` | Delegates to `private.is_evo_owner()`. | Keep private; shared owner-only predicate. |
| `private.evo_admin_list_gpon_report_items()` | Rejects unless `private.is_admin()` is true. | Owner-only; preserve guard. |
| `private.evo_admin_list_project_work_entries()` | Rejects unless `private.is_admin()` is true. | Owner-only; preserve guard. |
| `private.evo_admin_list_work_report_items()` | Rejects unless `private.is_admin()` is true. | Owner-only; preserve guard. |
| `private.evo_admin_list_work_reports()` | Rejects unless `private.is_admin()` is true. | Owner-only; preserve guard. |
| `private.evo_worker_list_work_report_items()` | Filters by `auth.uid()` and requires an active worker profile. | Worker-safe projection; preserve row filter and column allowlist. |
| `private.evo_reset_work_reports(text)` | Requires `auth.uid()` and `private.is_admin()`; archives before deleting report rows. | Destructive owner-only routine; never use Production for tests. |
| `public.evo_ensure_monthly_payroll(date)` | Requires `auth.uid()` and `private.is_admin()`; creates missing payroll rows for active workers. | Owner-only; preserve validation and idempotency. |
| `public.evo_save_monthly_payroll(...)` | Requires `auth.uid()` and `private.is_admin()`; validates worker, amounts, deductions, and payments. | Owner-only; preserve all validation. |

### Service-only token validator

`public.evo_validate_closeout_cron_token(text)` is SECURITY DEFINER and reads the named secret from Vault. Production grants EXECUTE to neither `anon` nor `authenticated`; the closeout worker invokes it with its service-role client. Keep the token in Vault and never expose it to the browser.

## Service-role server entry points

| Entry point | Caller authentication / scope | Branch decision |
|---|---|---|
| `api/evo-core.js` | Validates bearer token with Auth, checks active admin, then uses service role for read-only health data. | Owner guard added on security branch; GET-only/read-only. |
| `api/reports.js` | Validates bearer token/profile; worker reports use verified caller identity; admin operations are owner-gated on branch. | Keep worker report paths; owner-gate admin paths. |
| `api/workers/manage.js` | Validates bearer token/profile; admin mutations are owner-gated; self-profile lookup remains available for login. | Keep self-profile exception narrow; owner-gate all admin actions. |
| `api/director-notices.js` | Worker access is constrained to published notices and the caller's assignment/status; admin create/edit paths are owner-gated on branch. | Keep service-role-only table access and per-worker checks. |
| `api/installations.js` | Worker writes are constrained to the claimed installation; admin reads/mutations are owner-gated on branch. | Keep worker ownership checks and admin-only event projection. |
| `api/priority-tasks.js` | Validates user/profile and applies worker claim/completion rules; admin actions are owner-gated on branch. | Preserve atomic claim and worker identity checks. |
| `api/intervention-expenses.js` | Admin financial reads/reviews are owner-gated on branch. | Preserve financial role separation. |
| `api/gpon/reports.js` | Validates user/profile; admin review paths are owner-gated on branch; worker report paths remain scoped. | Preserve report ownership, approval, and contract-price guards. |
| `api/push/subscribe.js` | Validates bearer token and active profile; derives `user_id` from the verified Auth user, not request body. | Worker/admin subscription endpoint; no owner requirement. |
| `api/push/send-reminders.js` | Requires exact `Authorization: Bearer <CRON_SECRET>`; uses service role for scheduled 18:00/19:00 local delivery and idempotency records. | Cron-only; keep secret and retry/idempotency behavior. |
| `supabase/functions/evo-project-closeout-worker` | Production version 20 has `verify_jwt=false`; handler manually validates bearer tokens for the interactive admin path and uses a Vault-backed cron token for scheduled refresh. | Security branch now adds a caller-scoped `public.is_admin()` check to the interactive path. This Edge Function patch is not deployed to Production. |
| `.github/workflows/evo-monthly-backup.yml` | GitHub schedule/manual dispatch; uses repository secrets for DB export, Auth/Storage export, and email delivery. | Keep repository access minimal; branch-protection configuration could not be verified through the current GitHub integration. |

## Closeout Edge Function finding

The live Edge Function is ACTIVE at version 20 with `verify_jwt=false`. Its cron path already checks the Vault-backed token through `evo_validate_closeout_cron_token`, which is not executable by `anon` or `authenticated`. However, the interactive bearer path originally checked only `profile.role='admin'` and active status, not the private owner predicate. The security branch now creates a caller-scoped client using the injected publishable key (or legacy anon key fallback), forwards the caller's bearer JWT, and calls public `is_admin()` before any closeout refresh. The service-role client remains separate for the privileged refresh. This source change must be deployed to the Edge Function only after CI and owner approval; it has not been deployed.

## Remaining gates

1. Run the security guard, syntax checks, Deno type-check, and regression suite on a functioning runner.
2. In a safe environment, prove worker denial and owner success for payroll RPCs, reset RPC, and interactive closeout refresh.
3. Confirm the private schema is not unintentionally exposed through PostgREST; PostgreSQL EXECUTE grants alone do not prove API exposure.
4. Keep `CRON_SECRET`, Vault closeout token, service-role/secret keys, DB password, and backup email credentials server-side.
5. Do not deploy the Edge Function or merge the application owner guards to Production until the owner explicitly approves.


## Main/Production status reconciliation — 2026-12-09

The source-control status in the historical inventory above is superseded by this dated reconciliation. At main commit `252020172ccecb789b33a2086a39c94ad206966e`, the owner helper `lib/evo-owner-auth.cjs` is present and source search confirms calls from these server entry points: `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/director-notices.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, and `api/gpon/reports.js`. Vercel Production environment inventory confirms a sensitive `EVO_OWNER_USER_ID` variable exists for the Production target; its value was not read.

The app deployment for this main commit is READY on the Production target. This does not establish deployment of Supabase Edge Functions. The closeout Edge Function's live version and interactive authorization must be separately verified before its owner-check status can be marked deployed.

The two monthly payroll SECURITY DEFINER RPCs remain guarded by `auth.uid() IS NOT NULL` and `private.is_admin()`. Keep their guards and validate worker denial in a safe test environment before changing grants or function security mode. The five multiple-permissive-policy Advisor findings are distinct policy combinations, not identical duplicates; do not consolidate without preserving current row visibility.

CI has not completed its job steps in the audit evidence available for this update. Do not label the code fully tested. Remaining checks: working CI runner; authenticated owner success and worker denial for protected API/RPC operations in a safe environment; private-schema PostgREST exposure verification; and independent verification of the Production closeout Edge Function.

No function grants, RLS policies, table data, or Production business records were modified as part of this documentation reconciliation.
