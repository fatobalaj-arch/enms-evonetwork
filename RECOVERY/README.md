# EvoNetwork ENMS Recovery Snapshot
Snapshot: 2026-11-13 (Europe/Pristina)
Source branch: recovery/2026-11-13
Captured source commit: 1bc9590726d9eb1b9276a906770b5be62fe6c27a
Repository: https://github.com/fatobalaj-arch/enms-evonetwork
Source ZIP: https://github.com/fatobalaj-arch/enms-evonetwork/archive/refs/heads/recovery/2026-11-13.zip
Production: https://evonetwork.vercel.app/
Supabase ref: nuuwdhqifawprtdcghkz (Frankfurt, eu-central-1)

This branch preserves the complete Git source tree at the captured commit, including API routes, UI, PWA assets, configuration, workflows and all migration files present in Git at that commit. It is a stable recovery point.

IMPORTANT: this is not a database dump. At snapshot time the live database had 25 public tables and 30 applied migration records, while Git contained 18 migration SQL files. Supabase Auth had 8 users. Storage had 0 buckets and 0 objects. Native Supabase database backup/export, Auth recovery, and a restore test are still required for full disaster recovery. Vercel environment variables, database passwords, OAuth tokens and signing keys must be stored separately in a secure password manager and must never be committed here.

Restore outline:
1. Download this branch ZIP.
2. Restore a native Supabase database backup in Frankfurt.
3. Reconcile the 30 applied migration records against the 18 Git migration files before running any migrations; never blindly replay migrations on restored data.
4. Restore Auth users and separately secured environment variables.
5. Link Vercel to this repository and deploy the recovered source.
6. Test admin/worker login, installation claim/edit/status/history, work reports, finance, GIS, push reminders and PWA on Android/desktop.
7. Verify production aliases and perform a test restore.

Teams and vehicles/pickups are retired. The live public schema has no matching team/vehicle/fleet/pickup tables; current UI has no such module. GPS must remain absent and blocked by Permissions-Policy.
