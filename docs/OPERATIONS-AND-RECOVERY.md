# EVO operations and recovery guide

This guide describes the safe operating rules for the EvoNetwork Management System (ENMS).

## Production safety

- The production application uses the existing Supabase project. Do not run schema changes against production without reviewing the migration, its rollback plan, and the effect on existing records.
- Develop and verify changes on a separate branch first. A successful preview is not proof that production data operations are safe.
- Do not place Supabase service-role keys, database passwords, VAPID private keys, cron secrets, or email app passwords in source code, browser code, screenshots, or logs.
- The `VITE_*` variables are browser-visible by design. Never put a privileged secret in a variable with that prefix.
- Keep production deployments tied to reviewed commits. Do not merge an unverified change just to make a preview work.

## Automated quality gate

The GitHub Actions workflow `.github/workflows/evo-quality-gate.yml` runs on pull requests to `main` and pushes to `main` or the dated stable branch. It checks:
- JSON syntax for `package.json`, `manifest.json`, and `vercel.json`;
- JavaScript syntax for API handlers and the service worker;
- patch whitespace.

The workflow also checks inline JavaScript blocks embedded in `index.html`. These are static checks. They do not replace browser testing, worker-account testing, permission testing, or end-to-end checks against a separate test database.

## Existing monthly database export

The existing workflow `.github/workflows/evo-monthly-backup.yml` exports PostgreSQL roles, schema, and database data, stores an Actions artifact for 90 days, and emails the archive.

Required GitHub Actions secrets are:
- `SUPABASE_DB_URL`
- `SUPABASE_DB_PASSWORD`
- `GMAIL_APP_PASSWORD`

The workflow currently sends the archive to the address configured inside that workflow. Review the recipient before changing it.

**Important limitation:** the existing PostgreSQL dump explicitly excludes Supabase Auth-managed data and Supabase Storage objects. It is therefore not a complete disaster-recovery backup. Do not describe it as a complete backup until Auth users and Storage objects are backed up separately and a restore has been tested.

## Recovery checklist

1. Stop production changes while investigating the incident.
2. Identify the last known-good production deployment in Vercel.
3. Preserve the current Git commit, deployment ID, logs, and relevant timestamps.
4. Confirm the database backup artifact and its SHA-256 checksum are available.
5. Restore into a separate recovery project first. Never experiment with a restore over the live production database.
6. Verify schema, users, files, worker logins, installation orders, work reports, and push notifications.
7. Only after the recovery project passes verification should a controlled production recovery be planned.

## Before every production release

- Review the exact commit and changed files.
- Confirm the quality-gate workflow passes.
- Confirm no production database migration is being applied unintentionally.
- Test director and worker journeys on phones, including installation claims, priority tasks, daily reports, and navigation.
- Confirm the installed PWA receives the new version and does not keep stale cached assets.
- Keep the previous production deployment available for rollback.

## Read-only production audit (2026-11-12)

- The live Supabase project reports 16 applied migration-history entries, while the current stable Git branch contains 9 migration SQL files. The repository and database migration histories are not aligned. Do not run `db push`, apply migrations, or rewrite migration history until every missing migration is recovered or otherwise accounted for and reviewed.
- The Supabase security advisor reports 14 public tables with RLS enabled and no policies. A read-only grant audit showed those tables currently have privileges only for `postgres` and `service_role`, not `authenticated`. This appears consistent with server-only access, so do not add client grants or broad policies just to silence the advisor.
- The advisor flags `public.evo_reset_work_reports(text)` and `public.is_admin()` as SECURITY DEFINER functions executable by authenticated users. Their current function bodies were inspected: both check the signed-in user's active admin profile; the report-reset function archives current reports before deleting them. Keep these internal checks intact. Consider restricting direct RPC execution only after confirming the app's legitimate call paths, especially if the app uses `is_admin()` in RLS policies.
- Supabase Auth leaked-password protection is currently disabled. Enable it in the Supabase Auth password/security settings after confirming the intended password policy and user impact.
- The performance advisor reports unused indexes. Do not drop them based only on this snapshot; usage statistics may reset and some indexes may support infrequent but important workflows.

## Current known follow-up work

- Extend backup coverage to Supabase Auth users and Storage objects.
- Run a restore rehearsal in a separate Supabase project.
- Reconcile migration files in Git with the migration history recorded in the live Supabase project before any future schema deployment.
- Review the Supabase security-advisor findings. In particular, verify that privileged RPC functions retain their in-function admin checks and that tables with RLS but no policies are intentionally inaccessible through the client API.
- Create a separate test Supabase project and point preview deployments to it. Do not use the production database for experimental previews.
