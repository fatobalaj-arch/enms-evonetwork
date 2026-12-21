# Archived repository migration files

These SQL files were present in the repository before the production migration baseline was reconstructed from `supabase_migrations.schema_migrations` on 2026-12-21.

They are preserved byte-for-byte for audit and recovery, but are intentionally outside `supabase/migrations/` so Supabase CLI does not treat them as pending migrations.

The active `supabase/migrations/` directory is rebuilt from the live production migration ledger. Do not move files back into the active directory unless the migration is reviewed and confirmed as intentionally pending.
