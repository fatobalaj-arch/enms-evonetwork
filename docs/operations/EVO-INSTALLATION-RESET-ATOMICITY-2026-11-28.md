# EVO installation reset atomicity — 2026-11-28

## Verified current behavior

The production `evo_reset_installations_cycle(p_admin_id uuid, p_confirmation text)` is a postgres-owned `SECURITY DEFINER` function with an empty `search_path`. It validates the exact confirmation and active admin, then deletes installation events, entries, installations and batches.

The staged API now checks:
- explicit `export_ack=true`
- at least 140 completed installation rows
- no rows with status `claimed` or `in_progress`

Those API checks are defense-in-depth only. They occur before the destructive RPC and are **not atomic** with the deletes.

The live claim RPC `evo_claim_installation` updates an installation when `status='available'`, `claimed_by IS NULL`, and `published_at IS NOT NULL`. It does not check the batch's `is_published` flag. Therefore, unpublishing a batch alone would not close the race.

## Required atomic RPC change (not applied)

The reset RPC must own the final safety checks and serialize against imports, claims, status changes, entries and event writes in the same transaction.

Proposed transaction sequence:

1. Validate admin and exact confirmation.
2. Acquire exclusive table locks in a fixed order on:
   `public.evo_installation_batches`,
   `public.evo_installations`,
   `public.evo_installation_entries`,
   `public.evo_installation_events`.
3. Count completed installations; reject if fewer than 140.
4. Reject if any installation is `claimed` or `in_progress`.
5. Delete events, entries, installations and batches, returning deleted counts.

Example lock statement to include in the reviewed RPC body:

```sql
LOCK TABLE
  public.evo_installation_batches,
  public.evo_installations,
  public.evo_installation_entries,
  public.evo_installation_events
IN EXCLUSIVE MODE;
```

The lock makes concurrent claim/import/status/entry/event operations wait. If a claim commits first, the reset sees active work and aborts; if reset locks first, the claim resumes after reset and finds no available row.

## Release gate

- Keep the staged API count/ack checks.
- Replace the production RPC body through a proper reviewed migration after migration-history recovery/rebaseline.
- Test concurrent claim-vs-reset and import-vs-reset in a disposable Supabase project.
- Confirm a rejected reset leaves all rows, entries, events and batches unchanged.
- Do not run this SQL directly on production or reset the current cycle as part of the audit.
