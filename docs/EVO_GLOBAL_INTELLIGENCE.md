# EVO Global Intelligence Engine

## Purpose
One shared, conservative analysis layer for all EVO modules. It must understand spelling variation, Albanian diacritics, abbreviations, units, and catalogue terminology without guessing contractual meaning.

## Safety contract
- Exact normalized code, name, or explicitly approved alias may be matched automatically.
- Fuzzy similarity is suggestion-only and always requires director review.
- Unit mismatch, multiple exact matches, missing catalogue data, and missing project contract are blocking review states.
- Never create contract positions or prices from free text.
- Never rewrite approved/historical records or price snapshots.
- Duplicate prevention must use stable source IDs/idempotency keys, not text similarity alone.
- No financial posting from pending or rejected records.

## Shared implementation
- `lib/evo-intelligence.cjs`: canonical text normalization, unit normalization, conservative catalogue matching, and duplicate-line analysis.
- `api/reports.js`: daily free-text reports are parsed against the selected/inferred project's active contract. Contract item codes and units are authoritative; unresolved lines remain pending.
- `assets/evo-report-intelligence.js`: shared browser/server-safe parser for fibre cable operations, FDB/xhunt, splicing, and non-billable material evidence.
- `assets/app.js`: worker daily report is free-text first; catalogue positions and prices are not required in the worker form.
- `evo_work_report_intelligence_items`: stores line-level evidence, contract snapshots, review status, and reviewer attribution under RLS. Approval is blocked while any line remains unresolved.
- Monthly archive inserts are enriched with parsed intelligence lines before source reports are cleared.
- `tests/evo-intelligence.test.cjs`: contract-code, unit, operation, fibre-range, and material classification cases.
- `scripts/check-regressions.cjs`: release guard assertions for shared-engine use and safe fuzzy-match behavior.

## Universal document intake
- `api/document-intelligence.js`: role-scoped authenticated server-side OpenAI Responses API extraction with strict JSON Schema output and `store:false`. It does not write to EVO tables.
- Supported source types: JPG/JPEG, PNG, WEBP, PDF, XLS/XLSX, CSV/TSV, DOC/DOCX. AI payloads are capped at 3 MB; installation imports retain local OCR/XLSX/CSV fallbacks.
- `assets/evo-document-intelligence.js`: shared normalization, module classification, confidence/issues handling, and module-specific draft adapters for installations, daily work reports, GPON, and interventions.
- `assets/evo-installation-ocr.js`: grid-aware fallback for scanned Telekom tables; detects spreadsheet column separators and maps customer, address, phone, area, LC, OTT, username, and source notes. Uncertain customer rows remain visible for manual correction.
- Residential installations: AI extraction first, then OCR/XLSX/CSV fallback. Source comments are preserved in `evo_installations.comment`.
- Daily worker reports: active workers may use AI extraction to prefill the existing free-text report form. The existing report intelligence still resolves the project, contract positions, units and approval state. No report is submitted automatically.
- GPON: administrator can extract a GPON document, review/edit up to 100 rows, select the Rahovica subproject and create a submitted report. Approval and final closeout remain separate.
- Interventions: document extraction prefills the existing intervention creation form. Expense documents also prefill the existing intervention expense report, matching positions by exact code/name and unit; repeated positions are merged before submission. Workers can use this only for an active intervention they have claimed. The expense API still calculates prices from the contract and requires review/approval.
- Contract catalogue: AI extraction is connected to an editable line-by-line preview with validation for code, description, unit, quantity, price and duplicates. Existing workbook parser remains fallback.
- Historical work and project closeout: admins can extract a historical workbook/PDF, edit and save it as a draft, then map every line to an exact contract item (price from the project contract) or an exact material code/unit. Only after explicit posting does it enter closeout; draft rows do not affect project totals. Historical imports are blocked after a project is completed or archived.
- Dashboards, exports, and reconciliation continue to consume approved source records and ledgers; they are not direct document-ingestion targets.

## Required module integrations before production
1. Daily worker reports and their plain-text description paths — integrated; requires real worker/admin end-to-end verification.
2. GPON expansion reports and material implementation records.
3. Residential installations and indoor cable positions.
4. Project work positions and project closeout.
5. Interventions and priority-task expense reports.
6. Contract catalogue mappings and finance/billing ledger.
7. Director dashboards, exports, and reconciliation.

Each integration must resolve against the current project's own contract, preserve units, enforce approval state, and write through the existing source record/ledger exactly once.

## Release gates
- Run the complete regression suite and JavaScript/TypeScript checks.
- Test exact aliases, misspellings, ambiguous descriptions, unit mismatch, duplicate submissions, contract changes, reopening/reapproval, and historical snapshots.
- Reconcile project and director totals across every source module.
- Verify RLS and worker/admin boundaries.
- Deploy only after all gates pass. The database additions are backward-compatible; existing reports, historical totals, contract prices, and billing entries are not backfilled or rewritten.
