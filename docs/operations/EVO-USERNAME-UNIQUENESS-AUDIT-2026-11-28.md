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

## Required enforcement design — proposal only

The requirement is **one username per distinct client; never share/copy a username between different clients**. The installation table stores service orders, and the previous discussion did not explicitly decide whether the same client may have multiple orders using the same username. Therefore, a unique index on `username` alone may be too strict if one client can have multiple installation rows.

Before implementing:
1. Confirm whether one `evo_installations` row always represents one distinct client, or whether a client can have multiple service orders.
2. If each row is one client, a case-insensitive partial unique index on `lower(btrim(username))` may be suitable.
3. If clients can have multiple orders, enforce username-to-client ownership through a stable `client_id`/client-account record (or a reviewed transactional trigger/RPC). Repeated orders for the same client should resolve to the same client identity; a different client must not be allowed to claim that username.
4. Normalize and validate usernames in import and admin-edit flows; return a clear duplicate-client error and never auto-copy a username.
5. Generate the actual migration through the supported Supabase CLI workflow and test concurrent imports/edits in a disposable project.

No username constraint or client identity schema has been applied or committed as a migration. Current aggregate data has no duplicate username groups, so no existing username cleanup is needed.

Do not add a unique constraint to modem code: production currently has a repeated modem-code group, and modem is not safe to treat as globally unique without understanding those records.
