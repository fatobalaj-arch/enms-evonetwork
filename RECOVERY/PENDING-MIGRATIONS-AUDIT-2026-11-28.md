# Remaining pending migrations audit — 2026-11-28

After comparing local migration versions with live `supabase_migrations.schema_migrations`, 49 stale/superseded pending snapshots were preserved outside the active migration directory. Six pending migrations remain active:

1. `20261107000200_evo_monthly_work_reset_archive.sql`
   - Live archive table and reset function already exist.
   - Live function has an empty search_path and checks the active admin identity.
   - The migration is idempotent DDL/function reconciliation; it grants authenticated execution, with the function's admin check retained.
2. `20261107000201_push_report_reminders.sql`
   - Push subscription and reminder-run tables already exist with RLS enabled.
   - Current table grants are service_role-only; migration maintains that boundary.
   - Idempotent create-if-missing and privilege reconciliation.
3. `20261109000100_evo_priority_tasks.sql`
   - Priority task tables already exist with RLS enabled.
   - Current direct table access is service_role-only.
   - Idempotent baseline/index/privilege reconciliation; does not alter task rows.
4. `20261113000100_harden_priority_task_claim_search_path.sql`
   - Live claim function already has an empty search_path and service_role-only execute.
   - Safe no-op hardening.
5. `202611130002_offline_report_idempotency.sql`
   - Live `work_reports.client_submission_id` column and the matching partial unique index already exist.
   - Safe no-op reconciliation; prevents duplicate submissions when responses are retried.
6. `20261114210000_grant_lot4_catalog_select_authenticated.sql`
   - The catalog has RLS enabled and an admin-only SELECT policy using `private.is_admin()`.
   - The pending grant enables authenticated admin reads; workers remain blocked by the policy.

## Explicitly not applied
- No pending migration was applied to Production as part of this audit.
- The installation cycle reset was not called.
- No production data was deleted, rewritten, or reset.
- The remaining six are reviewed for idempotency and privilege behavior; they still require controlled migration execution and post-migration smoke tests before Production publication.

## Live verification notes
- Installed migration records: 204.
- Active local migration files: 210.
- Pending active migrations: 6.
- Duplicate active version identifiers: 0.
- Superseded/unsafe migration snapshots archived: 49.
- The old Rahovica anchor-normalization SQL was archived because its hard-coded project-position IDs do not exist in the live table and its Fundore duplicate check is case-sensitive.
- The old combined 39.50 EUR installation migration was archived; live billing has posted separate 42.0 and 43.0 lines and the combined lines are void.
