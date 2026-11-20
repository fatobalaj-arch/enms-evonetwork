# Production schema snapshot

Read-only snapshot exported from the live EVO Supabase project by the
one-time GitHub Actions workflow. This directory is an audit/reference
baseline, **not an active Supabase migration**. Do not move this SQL
into `supabase/migrations` or run it against production without a
reviewed migration-reconciliation plan.

`schema.sql` contains the application schemas exported by Supabase CLI.
`roles.sql` contains role settings. The CSV files inventory the live
migration history, public/private/storage objects, RLS policies, and
public/private functions. Supabase-managed Auth and Storage schemas
are not recreated by this schema dump; the policy inventory records
applicable Storage policies separately.

The snapshot includes no application table data, Auth users, passwords,
or Storage objects. Verify `SHA256SUMS` before using any file.
