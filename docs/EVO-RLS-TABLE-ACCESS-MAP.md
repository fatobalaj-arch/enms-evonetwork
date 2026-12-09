

## Production re-verification — 2026-12-09

This section records the follow-up read-only audit against the live Supabase Production project and supersedes older date-only verification notes above where they differ.

- Public schema contains 59 tables; all 59 have row-level security enabled.
- The same 12 tables listed above are reported by the Security Advisor as RLS-enabled with no policies. This remains intentional deny-by-default for direct client roles; no broad policy was added.
- No duplicate policies with identical table, command, roles, USING, and WITH CHECK definitions were found in the policy inventory.
- Performance Advisor reports multiple permissive SELECT policies on five tables: `evo_installation_batches`, `evo_installations`, `evo_intervention_expense_report_items`, `evo_intervention_expense_reports`, and `evo_priority_tasks`. The paired policies distinguish admin and worker/realtime access. Do not merge them without comparing their predicates and preserving the effective OR visibility rules.
- Security Advisor also reports leaked-password protection disabled. This is an Auth configuration item, not an RLS SQL fix; enable only after checking project plan and rollout impact.
- No RLS policies, table grants, or Production rows were changed during this re-verification.

The 12-table application mapping above remains the documented intended access model. Before any table is opened to direct client access, verify its current API/cron caller, worker identity derivation, ownership constraints, and integration tests. Advisor warnings are findings to review, not authorization to weaken access controls.
