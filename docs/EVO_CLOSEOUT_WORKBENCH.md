# EVO — Kolaudim / Closeout Workbench

Status: WORKING AREA ONLY — not merged into production.
Branch: `evo-closeout-workbench`
Purpose: collect verified closeout rules and implementation changes here; merge once audited and tested as one release.

## Source file reviewed
`Kolaudimi UB 24-Paldenic, seqisht dhe goranc.xlsx`
Sheet: `paldenic seqisht`
Rows used: material section rows 5–47; construction/professional work section rows 50–78; summary rows 81–84.

## Verified official closeout totals (Excel)
- Material contracted: €16,495.03
- Material realized: €14,395.74
- Construction/professional contracted: €12,147.92
- Construction/professional realized: €10,583.02
- Total contracted: €28,642.95
- Total realized (incl. VAT): €24,978.76
- Contract-to-realized difference: €3,664.19

## Contract positions present in this Excel
### Material (26 detail positions)
1.4; 4.2; 4.4; 5.2; 5.3; 7.1–7.7; 9.2; 13.2; 15.1; 15.2; 16.2; 19.1; 19.3; 22.1; 23; 24.1; 26.2; 27.2; 30.1; 31.4.

### Construction / professional work (20 detail positions)
1; 4; 5; 6; 10; 12; 13; 15; 22; 25; 26.2; 29.2; 32; 34.2; 40; 41; 45; 46; 48.1; 48.2.

## Sample verified quantities and rates from the Excel
- Material 4.4 Flat 12f: 17,550 m contracted; 14,550 m realized; €0.22/m; realized total €3,201.00.
- Material 5.2 ADSS 24f: 6,600 m contracted and realized; €0.62/m; €4,092.00.
- Material 5.3 ADSS 48f: 2,400 m contracted; 2,340 m realized; €0.77/m; €1,801.80.
- Material 9.2 aerial closure 48f: 14 contracted; 5 realized; €37.92/pc; €189.60.
- Material 16.2 integrated splitter box 1x8 SC/APC: 128 contracted; 83 realized; €8.66/pc; €718.78.
- Work 26.2 pipe duct permeability test Ø71–200mm: 1,200 m contracted; 950 m realized; €0.26/m; €247.00.
- Work 29.2 cable pull through ducts, 24–60f: 950 m contracted and realized; €0.32/m; €304.00.
- Work 32 aerial optical cable laying 1–72f: 27,600 m contracted; 23,840 m realized; €0.34/m; €8,105.60.
- Work 40 ODF/optical distribution box/closure installation: 149 contracted; 88 realized; €2.10/pc; €184.80.
- Work 41 fiber splicing: 792 fibers contracted and realized; €1.16/fiber; €918.72.
- Work 45 OTDR: 141 fibers contracted; 83 realized; €0.63/fiber; €52.29.
- Work 48.1 qualified worker: 3 h realized; €10.50/h; €31.50.
- Work 48.2 unqualified worker: 40 h contracted; 30 h realized; €5.25/h; €157.50.

## Confirmed rules for EVO closeout
1. A project closeout Excel must be generated from approved report lines, grouped only by that project's contract positions.
2. Material and construction/professional work must remain separate sections, as in the source workbook.
3. Each contract position retains its exact code, description, unit, contracted quantity, contract price (incl. VAT), realized quantity, and realized total (incl. VAT).
4. Realized quantity is not the contracted quantity; report the actual approved total. Do not mark the whole contract as realized.
5. Include contract positions even when realized quantity is zero; zero lines remain visible.
6. Never create a new contract position from free text. Unmapped or ambiguous report phrases must be held for review.
7. Do not mix units: meters, pieces, fibers, m³, m², and hours are distinct.
8. The report parser must not assume that a “closure” is the same as fibers spliced; a closure/box/terminal item needs the contract position and its matching unit.
9. If a report can map to both material and work (e.g. cable laid), record each only if the contract/report workflow supports both and avoid double-counting the same measured activity.
10. Contract quantity overruns must be flagged for review; do not silently cap or inflate quantities.

## Known ambiguity requiring review (not auto-mapped)
- “fundore”: Excel has drop cables by exact length (positions 7.1–7.7, 50m to 250m); phrase alone is insufficient to choose a position.
- “FDB”: must identify exact material type/contract position; work installation may map to work position 40.
- “xhuntë 24f”: this Excel's material list contains position 9.2 for 48f closure, not a distinct 24f material line. Do not add a 24f material position outside this contract. Installation may map to work position 40 if approved by contract rules.
- “5 fije spais”: map to work position 41 only when it means five fiber splices, not five closures or five splice events with a different measurement basis.

## Work status
### Verified from source (analysis complete)
- Excel structure and section separation.
- Contract vs realized totals.
- The 26 material detail lines and 20 construction/professional detail lines.
- Example position/unit/rate mappings above.
- Need for ambiguity review rather than inventing positions.

### Implementation / test still pending
- Audit EVO's plain-text worker report parser and all contract-position mapping paths.
- Reconcile the current Hani i Elezit source lines and official Excel totals; then validate Rahovica against Rahovica's own project contract.
- Test duplicates, ambiguous phrases, unit mismatches, quantity overruns, and multi-contract projects.
- Keep GPS disabled and preserve live data/worker accounts.
- Mobile worker-list overflow fix is already in the current production baseline; closeout and other changes stay in this branch until final merge.

## Release rule
No changes from this workbench branch go to production individually. Complete changes, review the diff, test, then merge/publish once.

## Code audit findings and staging fixes (not live)

### Existing closeout worker behavior observed
- It assembles approved work reports, approved GPON reports, project work entries, closed interventions/approved intervention expenses, posted historical billable import lines, and completed installations with posted billing snapshots.
- It groups by contract item and unit, and keeps some included/non-billable evidence classifications.
- It builds a closeout snapshot; this worker alone is not proof that a contract-layout Excel export has been generated and reconciled end-to-end.

### Safe fixes committed to this workbench branch
- Removed fallback from a project's missing `contract_id` to the global default contract in the closeout worker. A project without its own contract now fails closeout refresh with a clear error instead of being silently evaluated against a potentially wrong contract.
- Saved closeout mapping IDs are now accepted only when the referenced contract item exists in the current project's contract item list. A stale mapping to another contract cannot be returned as the closeout match.
- Added regression guards for both rules in `scripts/check-regressions.cjs`.

### Not yet verified
- Full regression suite/build has not been executed against a checked-out working tree in this environment.
- No edge function has been deployed from this branch.
- No project data was changed by these code edits; the branch has not been merged or published.
- The Excel generator has been inspected and its material/work section totals and realized-total column corrected. A full approved-report-to-Excel reconciliation against the actual Hani i Elezit and Rahovica project records remains pending.

## Additional closeout/export work added to staging (not live)

### Closeout UI and export
- The closeout UI now requires `projects.contract_id`; it no longer falls back to the global default contract.
- Saved UI mappings are accepted only if their contract item belongs to that project's filtered contract-item list.
- A free-text/unmapped work row or a missing/conflicting price blocks the official Excel download. It is not emitted as a `SHTESË` row.
- Work-report/project-position lines carry their `source_catalog_id` into closeout classification.
- Catalog rows whose official `lot4_ferizaj_catalog.category` is `Materiali` are classified separately by catalog ID/code/name/unit and official catalog price. They are not treated as contract work rows.
- Export is divided into material and construction/professional sections.
- Project-specific planned quantities are taken from `project_positions.planned_quantity`, not from the whole LOT contract estimated quantity. Project positions assigned to the contract are kept with zero realized quantity when included in project scope.
- Material planned quantities are only shown when a project-specific material plan is present; the full LOT catalog quantity is not falsely used as the project's planned quantity.

### Project closure flow
- Clicking `Mbyll projektin` now routes the administrator through the closeout/export page instead of directly setting project status to completed.
- After Excel export, the final close button requests an on-demand refresh of the current project's closeout snapshot.
- The Edge Function supports an authenticated administrator refresh for one project, while retaining its cron-token path for scheduled refresh.
- A new migration strengthens the database closure guard: snapshot contract must equal the project's assigned contract, revision must be current, and unresolved/unpriced rows prevent closure.
- Explicitly marked extra/unmapped rows now count as unresolved; they cannot make the snapshot ready.

### Test status
- JavaScript syntax/local-reference check passed on an earlier staging commit after the closeout UI changes.
- Regression checks initially exposed stale existing assertions (dashboard route and old unit-grouping expression); those assertions have been updated to match the current dashboard route and catalog-first unit-safe grouping.
- Latest GitHub checks on commit `a9a1daca1f3905f430dd6de8f7d17d55d9b63b8c` passed: application-file validation and JavaScript syntax/EVO regression guards. No production deploy or Edge Function deploy has occurred.
- No live project data was changed by these code edits.


## Project workbench refinements (staging)
- While a project is open, the project-position list is separated into **MATERIALI** and **PUNËT NDËRTIMORE DHE PROFESIONALE** sections.
- Administrators can add materials from the official material catalog by catalog ID; duplicate material positions are blocked. Materials do not create contract work positions.
- The project-view Excel export control was removed; the official closeout Excel is available only through the final project-closeout flow.
- The closeout workbook now includes material and work subtotals, a combined contracted total, and places the realized total in the realized-total column. Missing material prices remain unresolved and cannot be treated as €0.
- These changes remain in draft PR #167; no production or live project data was changed.


## Additional project-plan safety
- Project view now separates official material catalog rows, contract-linked work, accessories explicitly included in cable laying, and unresolved positions needing review.
- Administrators can explicitly link an unresolved project position to a project-contract item or an official catalog material; the choice is validated against the selected project contract/catalog before saving.
- Deactivated positions are hidden from the active plan. Final Excel export and final closure recheck active plan positions and block unresolved items rather than omitting them silently.
- Read-only production schema audit confirmed project_positions.source_catalog_id and nullable contract_item_id support this workflow. The material catalog currently has 121 material entries and all 121 have a price.
- Read-only project-plan audit found 5 active non-accessory positions without a contract/catalog link across active projects; these will need explicit mapping or removal from the active plan before closeout can complete. No production data was modified.


## Additional production audit — GPON cable evidence (2026-12-05)

Read-only production checks for project **Rahovica** found 5 approved GPON reports and 71 approved report items. There are 9 unique worker-source links, 62 historical/imported lines, and no duplicate source_report_item_id values. The 14 rows without a direct contract_item_id are accessory/evidence rows; the closeout snapshot currently classifies fundore, KAPSE FLAT, and anchoring devices as included in cable position 32.0, rather than adding separate billable contract positions.

### Cable quantities that must remain distinct in project evidence

| Cable type | Approved quantity |
|---|---:|
| ADSS 12F | 610 m |
| ADSS 24F | 924 m |
| ADSS 48F | 2,335 m |
| ADSS 72F | 2,540 m |
| FLET 2F | 6,680 m |
| FLET 12F | 36,685 m |
| **Total cable laying evidence** | **49,774 m** |

The current closeout grouping key used only contract item ID + unit, so all cable types linked to contract item 32.0 were merged into one line. This concealed the FLET 12F material-implemented classification.

### Staged correction on evo-closeout-workbench (not production)

- The closeout worker and browser closeout UI now group ADSS/FLET cable evidence by normalized cable type + unit, even when all are mapped to contract position 32.0.
- FLET 12F remains a billable activity under contract position 32.0, while retaining the explicit materialStatus="implemented" classification.
- The UI displays the classification as **Material i implementuar — përfshihet në pozicionin 32.0**.
- The official Excel export adds a separate evidence note for implemented FLET 12F without adding a second financial amount or double-counting the 32.0 contract quantity.
- Regression guards cover the separate cable grouping and implemented-material label.

Do not refresh the production closeout snapshot or deploy the edge function until the workbench branch passes CI and is reviewed together with the remaining closeout/export rules.


### Additional source-link integrity audit — Rahovica (2026-12-05)

The 9 GPON-to-worker source links are unique, but two links connect different position names and units and must not be silently treated as the same work:

- Worker source: fiber splicing, 16 fibers → GPON line: FDB, 16 pieces.
- Worker source: fiber splicing, 24 fibers → GPON line: ADSS 24F, 24 meters.

These are held as explicit source-link review blockers in the staged closeout logic; no production report item was edited.

Two other worker source lines describe 1X8 SC/UPC integrated splitter boxes (6 + 1 pieces). They map to official material catalog item 16.3 at €8.41 each, while the GPON lines represent FDB installation under work position 40.0. The staged closeout now preserves the seven 1X8 SC/UPC units as separate material rows instead of suppressing them because a GPON work line references the source report item.

Matching FDB, splice, and XHUNT source links remain deduplicated where their source position and GPON position agree (including the explicit XHUNT 24F naming variant).


### Additional closeout readiness correction — material evidence (2026-12-05)

Production Intervenimet had one row named “Fundore – evidencë, pa pagesë”, 204 pieces, already marked as official material evidence. The browser UI excluded material rows from the missing-price blocker, but the Edge closeout worker did not. This caused a false `review_needed` status.

The staged worker now excludes `isMaterial` rows from missing-price work blockers, matching the UI behavior. It does not assign a price or create a new billable position for the 204 fundore.

### Current staged quality gates

- EVO stability tests: PASS.
- Application syntax and static checks: PASS.
- EVO regression guards: PASS.
- No production project snapshots, reports, GPON items, or financial ledger rows were modified by this workbench pass.
