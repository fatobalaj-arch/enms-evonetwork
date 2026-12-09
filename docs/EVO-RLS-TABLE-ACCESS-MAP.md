# EVO Production RLS access map
Date: 2026-12-08
Project: `nuuwdhqifawprtdcghkz`

## Verified baseline

A read-only Production query confirmed all twelve tables below have RLS enabled, no RLS policies, and no direct table privileges for `anon` or `authenticated` (SELECT/INSERT/UPDATE/DELETE). `service_role` has the server-side table privileges. This is a deliberate deny-by-default boundary, not a reason to add blanket policies.

Do not add broad `TO authenticated USING (true)` policies. User workflows must continue through the authenticated server API, which validates the JWT and applies role/ownership checks before using the server-side client.

## Table-by-table decision

| Table | Current application path / evidence | Decision |
|---|---|---|
| `evo_daily_report_opens` | No active API/browser reference found in the current source search; recovery snapshot recorded zero rows. | Keep service-role-only. Confirm no scheduled job/trigger dependency before any retirement. |
| `evo_director_daily_report_status` | `api/director-notices.js` creates assignments, reads a worker's own status, and updates accept/complete status using the verified caller ID. | Keep service-role-only. Preserve worker-to-report assignment checks in the API. |
| `evo_director_daily_reports` | `api/director-notices.js` lists published notices for workers and allows admin create/edit; claim uses an atomic `claimed_by IS NULL` update. | Keep service-role-only. Preserve published-state, role, owner, and claim checks. |
| `evo_installation_entries` | `api/installations.js` reads entries for visible batches and allows writes only for the assigned worker or admin; worker projection omits admin-only fields. | Keep service-role-only. Preserve claim ownership and column projection. |
| `evo_installation_events` | `api/installations.js` reads event history for admin requests; writes are handled server-side. | Keep service-role-only. Do not expose event history directly to workers. |
| `evo_intervention_events` | Migration `20261120170608_secure_legacy_intervention_events_service_role_only` explicitly removed authenticated/anon access and retained the service-role path. | Keep service-role-only; do not restore the old broad read policy. |
| `evo_interventions` | Legacy intervention table; no current direct browser/API workflow was found in the source search. EVO CORE performs a server-side read-only count. | Keep service-role-only. Check legacy RPC/trigger dependencies before considering retirement. |
| `evo_priority_task_events` | Event/history table; no direct browser/API table access found in the current source search. | Keep service-role-only. Review trigger/RPC writers before any change. |
| `positions` | Qualification catalogue referenced by `work_positions.qualification_position_id`; no direct browser table access found in the current source search. | Keep service-role-only. Continue exposing only approved projections through server routes/views. |
| `push_reminder_deliveries` | `api/push/send-reminders.js` records successful deliveries and checks prior delivery dates. | Keep service-role-only; cron/server workflow only. |
| `push_reminder_runs` | `api/push/send-reminders.js` checks/inserts the daily run marker to keep reminders idempotent. | Keep service-role-only; cron/server workflow only. |
| `push_subscriptions` | `api/push/subscribe.js` validates the caller's JWT/profile and writes the subscription for that user; other server routes read and clean up expired subscriptions. | Keep service-role-only; never let clients choose another user's `user_id`. |

## Verification notes

- Production Advisor reports exactly 12 `rls_enabled_no_policy` findings, matching this inventory.
- Direct table privileges are false for both `anon` and `authenticated` across all four operations on all twelve tables.
- Direct table privileges are present for `service_role`, which is used only in server-side API/cron code.
- The current security branch adds owner checks to admin paths in the listed server APIs; worker paths retain their per-user checks.
- No RLS policy or table grant was changed during this audit.

## Required follow-up before changing this boundary

1. Keep each table service-role-only unless a concrete direct-client workflow is approved and has a row-level policy design.
2. For every service-role route, verify the bearer token with Supabase Auth before data access, check the active profile/role, derive worker identity from the verified JWT, and constrain every query by that identity where applicable.
3. Add integration tests for worker-to-worker isolation, unauthorized writes, unauthenticated denial, and admin-only actions in a safe environment.
4. Do not delete legacy tables or add policies until all functions, triggers, scheduled jobs, foreign keys, and application callers have been mapped.


## Production re-verification — 2026-12-09

This section records the follow-up read-only audit against live Supabase Production.

- Public schema contains 59 tables; all 59 have row-level security enabled.
- The same 12 tables listed above are reported by the Security Advisor as RLS-enabled with no policies. This remains intentional deny-by-default for direct client roles; no broad policy was added.
- No duplicate policies with identical table, command, roles, USING, and WITH CHECK definitions were found in the policy inventory.
- Performance Advisor reports multiple permissive SELECT policies on five tables: `evo_installation_batches`, `evo_installations`, `evo_intervention_expense_report_items`, `evo_intervention_expense_reports`, and `evo_priority_tasks`. The paired policies distinguish admin and worker/realtime access. Do not merge them without comparing predicates and preserving effective OR visibility.
- Security Advisor reports leaked-password protection disabled. This is an Auth configuration item, not an RLS SQL fix; review plan and rollout impact before enabling.
- No RLS policies, table grants, or Production rows were changed during this re-verification.

The 12-table mapping above remains the intended access model. Before opening any table to direct client access, verify its current API/cron caller, worker identity derivation, ownership constraints, and integration tests.
