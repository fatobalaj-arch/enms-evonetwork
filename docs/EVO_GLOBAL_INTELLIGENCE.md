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
- `api/document-intelligence.js`: administrator-authenticated, server-side OpenAI Responses API extraction. Uses `store:false`; it never writes to EVO tables.
- Supported source types at the API boundary: JPG/JPEG, PNG, WEBP, PDF, XLS/XLSX, CSV/TSV, DOC/DOCX. AI payloads are capped at 3 MB to stay within the Vercel request limit; larger files use each module's deterministic parser where available.
- `assets/evo-document-intelligence.js`: shared normalization, module classification, confidence/issues handling, and safe conversion to installation draft rows. Missing identifiers remain visible for correction and cannot be silently imported.
- `assets/evo-installation-ocr.js`: grid-aware fallback for scanned Telekom tables; detects spreadsheet column separators and maps customer, address, phone, area, LC, OTT, username, and source notes.
- Installation uploads use AI extraction first and OCR/XLSX/CSV fallback second. Contract catalogue imports use the same AI extractor and fall back to the existing workbook parser. Both remain preview-first; no upload is posted automatically.
- Daily work reports and intervention/priority-task text continue to use the existing shared report-intelligence and conservative contract-matching layer.

## Integration status
- Daily worker reports: shared text intelligence and contract matching are present; real worker/admin end-to-end verification remains required.
- Residential installations: universal document extraction plus grid-aware OCR fallback is connected to the import preview.
- GPON expansion: administrator can extract a GPON document, review/edit up to 100 rows, select the Rahovica subproject and create a submitted report; approval and closeout remain separate.
- Interventions: administrator can extract an intervention document to prefill the new-intervention form; the director must review and submit it manually.
- Contract catalogue: universal document extraction is connected to the contract preview; existing Excel parser remains fallback.
- Interventions: document extraction pre-fills the existing intervention creation form. Expense lines and contract matching are still entered/reviewed through the existing completion and expense workflows.
- GPON expansion: reviewed document import is connected to the existing report submission API. Material implementation remains dependent on GPON report review and category mapping.
- Historical work and project closeout: existing source/ledger and closeout safeguards remain; universal document-import adapters are not yet connected.
- Dashboards, exports, and reconciliation: continue to consume approved source records and ledgers; they are not direct document-ingestion targets.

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
