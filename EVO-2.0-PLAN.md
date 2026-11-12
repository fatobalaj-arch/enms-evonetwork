# EVO 2.0

Isolated development branch: feat/evo-2.0-foundation

- Preserve production data and existing workflows.
- No GPS or browser geolocation.
- Modernize director and worker dashboards.
- Improve installation queue, priority tasks, reports, and PWA update reliability.
- Add materials and stock tracking only after Supabase migration history is reconciled.
- Never apply guessed migrations or deploy to production without a verified release.
- Run automated checks; do not ask the director or workers to perform technical tests.

Release sequence: migration and backup audit; UI improvements without database changes; operations regression checks; inventory schema review; full isolated verification; production release review.