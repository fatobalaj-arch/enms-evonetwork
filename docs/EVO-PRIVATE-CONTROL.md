

## Status reconciliation — 2026-12-09 (main and Production)

This dated section supersedes earlier statements in this document that the owner-guard application code exists only on a security branch or has not reached Production. The current `main` commit audited for this record is `252020172ccecb789b33a2086a39c94ad206966e` (`EVO ONE mobile title and dock spacing`). Source search on that exact repository branch confirms the owner helper `lib/evo-owner-auth.cjs` and its use in these API handlers: `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, `api/gpon/reports.js`, and `api/director-notices.js`. The helper uses server-side `EVO_OWNER_USER_ID`; no owner UUID or email is recorded here.

Vercel Production environment inventory confirms a sensitive `EVO_OWNER_USER_ID` variable is configured for the Production target. Secret values were not requested or exposed during this audit. Production deployment for the audited main commit is READY and targets `main`.

### Current verification limits

- Supabase Production read-only audit: 59/59 public tables have RLS enabled; 12 tables remain RLS-enabled with no direct policies; no identical duplicate policies were found.
- Security Advisor: the two monthly payroll SECURITY DEFINER RPCs remain authenticated-executable but explicitly call `private.is_admin()`; preserve those guards. Leaked-password protection is reported disabled and requires an Auth dashboard/configuration decision.
- Performance Advisor: five tables have multiple permissive SELECT policies; retain the distinct admin/worker/realtime predicates until their OR semantics are reviewed and tested. Seventy unused-index advisories are not grounds for deletion without workload evidence.
- The previous CI attempts failed before job steps started. No claim is made that regression, browser, authenticated worker/admin, or Deno tests ran successfully in this audit.
- Production READY confirms deployment state, not complete UI or end-to-end correctness. Manual login and module tests remain an explicit release gate for the owner.
- The interactive closeout Edge Function's Production version and authorization behavior must be checked independently before claiming that its owner-boundary change is deployed. Do not infer Edge Function deployment from the Vercel app deployment.

No payroll, salary, contract, price, report, project-closeout, or other business data was changed in this documentation update. No RLS policy or database grant was changed.
