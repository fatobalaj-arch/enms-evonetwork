# EVO installation username uniqueness audit — 2026-11-28

## Read-only production findings

Queried the active Supabase project using aggregate-only SQL; no customer names, usernames, phone numbers, or modem values were returned.

- Installation rows: 44
- Non-empty `username`: 41
- Duplicate username groups after `lower(btrim(username))`: 0
- Extra duplicate username rows: 0
- Duplicate OTT username groups: 0
- Duplicate modem-code groups: 1 (6 rows in that group; 5 extra rows)
- Duplicate OTT-code groups: 0

Production indexes on `public.evo_installations` include the primary key and a unique index on `identity_key`. There is **no unique index on `username`**. The API's fallback identity key currently combines username with customer name, so the identity-key uniqueness constraint does not guarantee global username uniqueness across different customers.

## Required behavior

A client's username must be stored only for that client and must not be copied/reused for another client. The database should enforce this as well as the form/API.

## Candidate database safeguard — proposal only

After the migration-history recovery/rebaseline is resolved and this is tested in an isolated database, consider a case-insensitive unique partial index:

```sql
CREATE UNIQUE INDEX evo_installations_username_norm_uidx
ON public.evo_installations (lower(btrim(username)))
WHERE username IS NOT NULL AND btrim(username) <> '';
```

This SQL is a proposal only. It has **not** been applied to production or committed as a migration. Before adopting it:
1. Confirm whether username uniqueness is global across all installation history, including completed/reset cycles.
2. Confirm the intended normalization (case and whitespace only, or a stronger username normalization).
3. Validate all existing rows and test concurrent imports/edits in a disposable Supabase project.
4. Add matching user-facing duplicate error handling in import and admin edit flows.
5. Generate the migration through the supported Supabase CLI workflow and include it in the staged release batch.

Do not add a unique constraint to modem code: production currently has a repeated modem-code group, and modem is not safe to treat as globally unique without understanding those records.
