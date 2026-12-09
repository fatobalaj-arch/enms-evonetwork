# EVO Push reminder delivery audit
Date: 2026-12-08
Scope: read-only Production audit. No subscriptions, reminder rows, or worker profiles were changed.

## Current subscription coverage

- Active workers: **8**.
- Active workers with at least one Push subscription: **3**.
- Active workers without a Push subscription: **5**.
- Current Push subscription rows: **10** total — 3 belonging to active workers and 7 belonging to the active admin across multiple endpoints.
- Subscriptions belonging to inactive, deleted, or non-worker profiles: **0**.

The worker UI already displays the **“Aktivizo njoftimet”** button for active worker/admin profiles. The five workers without a subscription need to enable notifications on their own device/browser. The cron cannot send Push to an account that has not subscribed.

## Delivery history

- Latest daily run marker: **2026-12-08 17:24:42 UTC** (18:24:42 Kosovo local time).
- 2026-12-08 delivery records: **3**, for **3 distinct workers**.
- Total reminder-run rows: **30**; total delivery rows: **67**.
- In the 30-day window 2026-11-09 through 2026-12-08, run markers exist for 29 dates; **2026-11-22** has no run marker.
- Despite the missing 2026-11-22 run marker, the delivery table records 4 successful deliveries to 4 distinct users that date. This may indicate a partial run that delivered notifications but did not complete the final run-marker insert; the cause is unconfirmed.
- From 2026-11-23 through 2026-11-27, five delivery rows per day were recorded for four distinct users. From 2026-11-28 onward, delivery counts generally reflect three subscribed workers; 2026-12-02 has two delivery rows.

The reminder route inserts delivery rows after successful Push sends and inserts the daily run marker only after the send loop completes without failures. A failed endpoint can therefore leave successful delivery rows without a run marker; the delivery table prevents duplicate sends to already-delivered subscription IDs on a same-day retry.

## Scheduled time and Vercel plan behavior

The current `vercel.json` defines UTC cron slots at 16:00 and 17:00. The handler uses `Europe/Belgrade` (same local time as Kosovo) and only sends in the 18:00 or 19:00 local hour, so the two slots cover winter/summer time and allow a later retry if delivery was incomplete.

The observed 17:24 UTC send on 2026-12-08 is 18:24 local. This is consistent with the Vercel Hobby plan: Vercel documents Hobby Cron scheduling precision as **per-hour (±59 minutes)**, not exact-minute execution. Pro supports per-minute precision. Therefore 18:24 is not evidence of a code defect; it is within the Hobby plan's documented scheduling window.

Runtime logs older than one hour are not retained on this Vercel Hobby project, so the exact cause of the 2026-11-22 missing run marker could not be diagnosed from runtime logs.

## Decision / no-change record

- The Push cron is operating and delivered to every currently subscribed worker on 2026-12-08.
- Five of eight active workers have not enabled Push. The next operational step is to have those five workers press **“Aktivizo njoftimet”** and allow browser notifications.
- Do not change the UTC cron schedule to compensate for the 18:24 run; the observed time is allowed by Hobby plan precision. Exact 18:00 delivery requires a minute-precise scheduler (Vercel Pro or an approved external scheduler).
- Investigate the 2026-11-22 partial-run marker separately if needed; do not fabricate a run row or re-send historical reminders.
- No Production data was modified during this audit.
