# EvoNetwork ENMS — Recovery Snapshot

Snapshot date: 2026-11-13 (Europe/Pristina)
Repository: https://github.com/fatobalaj-arch/enms-evonetwork
Recovery branch: `recovery/2026-11-13`
Source commit captured: `1bc9590726d9eb1b9276a906770b5be62fe6c27a`
Production Vercel project: `enms-evonetwork`
Production domain: https://evonetwork.vercel.app/
Supabase project ref: `nuuwdhqifawprtdcghkz` (Frankfurt, eu-central-1)

## What this snapshot preserves
- Complete Git source tree at the captured commit, including API routes, UI, PWA assets, configuration, workflow files, and all migration files present in Git at that commit.
- Git history remains available in the original repository.
- This branch is a stable recovery reference and should not be force-pushed or deleted.

Download the source snapshot:
https://github.com/fatobalaj-arch/enms-evonetwork/archive/refs/heads/recovery/2026-11-13.zip

## Important: database backup status
This repository snapshot is NOT a PostgreSQL data dump. The live Supabase database had 25 public tables and 30 applied migration records at snapshot time, while the repository contained 18 SQL migration files. The database's current schema/data, Supabase Auth users, project secrets, Vercel environment variables, and provider-side settings must be backed up separately using the Supabase/Vercel dashboards. Do not treat this Git snapshot as a complete disaster-recovery backup until a native Supabase backup/export and a restore test are completed.

At snapshot time: 8 Auth users; 0 Storage buckets; 0 Storage objects. Never place service-role keys, database passwords, OAuth tokens, VAPID private keys, or user passwords in this repository.

## Restore outline
1. Download this branch ZIP or clone the branch.
2. Create/restore a Supabase project in Frankfurt.
3. Restore the native Supabase database backup (schema + data) and Auth users using the supported Supabase backup/restore process. Do not replay the Git migration files blindly on top of a restored live database.
4. Reconcile the 30 applied database migrations against the repository migration files before any schema change.
5. Restore Vercel environment variables from a separately secured password manager/export, then link the project to this repository.
6. Deploy the exact recovered source branch and verify login as admin and worker, installation lifecycle, report submission/approval, finance totals, GIS rendering, push reminders, and PWA refresh.
7. Confirm domain aliases and run a restore test before declaring recovery complete.

## Retired features
Teams and vehicles/pickups are retired. The live database has no public tables matching team, vehicle, fleet, or pickup. The current app source contains no such module; the only textual references are a code comment explaining the retirement. Do not recreate these modules during restore.

## GPS
GPS/geolocation tracking is retired and must remain absent. Browser geolocation is blocked by Permissions-Policy.
