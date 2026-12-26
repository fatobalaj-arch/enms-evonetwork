# EVO release candidate — 2026-12-26

These SQL files are **staged release candidates only**. They are not in `supabase/migrations`, are not part of the applied production baseline, and have not been executed against Supabase.

Before any controlled release:
1. Review the SQL and confirm the live schema matches the expected columns, constraints, functions and triggers.
2. Apply only with explicit release approval and a verified backup/restore point.
3. Verify report submission, manual line resolution, approval, intervention completion and historical ledger preservation against a staging database. Confirm the release disables the legacy contract-mapping, price-snapshot, billing-sync and diary-capture triggers on operational reports, while retaining Construction Book synchronization.
4. Only after successful application should the active migration baseline manifest be updated.

These candidates remove only legacy triggers and constraints from the operational report path; they do not delete contract records, posted billing rows, report history, diary history or Construction Book data. The separate Construction Book synchronization triggers must remain enabled.

Do not move these files into the active migrations folder or run them against Production as part of a normal Vercel deployment.
