

## Main/Production status reconciliation — 2026-12-09

The source-control status in the historical inventory above is superseded by this dated reconciliation. At main commit `252020172ccecb789b33a2086a39c94ad206966e`, the owner helper `lib/evo-owner-auth.cjs` is present and source search confirms calls from the following server entry points: `api/evo-core.js`, `api/reports.js`, `api/workers/manage.js`, `api/director-notices.js`, `api/installations.js`, `api/priority-tasks.js`, `api/intervention-expenses.js`, and `api/gpon/reports.js`. Vercel Production environment inventory confirms a sensitive `EVO_OWNER_USER_ID` variable exists for the Production target; its value was not read.

The app deployment for this main commit is `READY` on the Production target. This does not establish deployment of Supabase Edge Functions. The closeout Edge Function's live version and interactive authorization must be separately verified before its owner-check status can be marked deployed.

The two monthly payroll SECURITY DEFINER RPCs remain guarded by `auth.uid() IS NOT NULL` and `private.is_admin()`. Keep their guards and validate worker denial in a safe test environment before changing grants or function security mode. The five multiple-permissive-policy Advisor findings are distinct policy combinations, not identical duplicates; do not consolidate without preserving current row visibility.

CI has not completed its job steps in the audit evidence available for this update. Do not label the code fully tested. Required remaining checks are: working CI runner; authenticated owner success and worker denial for protected API/RPC operations in a safe environment; private-schema PostgREST exposure verification; and independent verification of the Production closeout Edge Function.

No function grants, RLS policies, table data, or Production business records were modified as part of this documentation reconciliation.
