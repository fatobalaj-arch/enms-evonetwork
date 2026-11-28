# EVO active project contract-mapping audit — 2026-11-28

## Verified counts

- The project note from earlier review distinguished 65 active positions and 2 inactive positions under an archived project; the decision was to preserve all 67 contract line items. The contract-item table itself has no active/inactive flag, so do not delete two items based only on that count.

- Source workbook `Lot4_Punet_Ndertimore_Profesionale(1).xlsx`: 67 contract line items, 48 main position numbers. The active contract in Supabase has 67 items and 67 catalog mappings.
- `lot4_ferizaj_catalog`: 67 construction/professional-work rows and 121 material rows. The 121 material rows are a separate category; the app's contract catalog filters to construction/professional work. Do not delete material history.
- Across 5 active projects: 49 active project-position rows; 33 have `contract_item_id`; 16 do not. All 5 active projects use the default contract.
- All 16 unlinked rows have no `source_catalog_id` and no default-contract catalog mapping; they are legacy/manual positions, not a missing project-level contract assignment. The current contract-picker form links newly added positions directly to the project's contract item.
- Archived projects contain legacy positions; do not modify archived project mappings as part of this audit.

## 16 unlinked positions across active projects

| Position | Category | Unit | Candidate / review |
|---|---|---|---|
| Patch Panel 72F | equipment | piece | Not an exact contract match. Contract has 72-fiber ODF item 33.2 at €21, while patch-panel items 34.1/34.2 are 12/24 fibers. Manual confirmation required. |
| Pigtella | equipment | piece | Pigtail is included in contract descriptions for outlet installation (38.0) and splicing (41.0). Avoid separate billing unless contract scope confirms. |
| Ndërhyrje në FDB ekzistuese | FDB | piece | Candidate item 40.0 (optical distribution cabinet/box mounting, €2.10), but “intervention on existing” may differ from new installation; confirm. |
| FTB 1×8 | FTB | piece | Candidate item 36.0 (splitter installation 1×2–1×64, €10.50); verify FTB work scope before linking. |
| FUNDORE | Fundore | piece | Reinforcement device; may be included in aerial/secondary-network installation. Do not add a separate contract charge without confirmation. |
| KUTI | infrastructure | piece | Ambiguous: item 39.0 junction box (€2.10) or item 40.0 distribution box (€2.10). Need exact box type. |
| Testime | infrastructure | m | Candidate item 26.1/26.2 pipe passability test (€0.26/m), but verify tested pipe diameter and method. |
| KAPSE FLAT | Kapse | piece | Reinforcement device; likely part of aerial cable position scope. Keep recorded as a device, do not bill separately without confirmation. |
| PAJISJE ANKORUESE ADSS | anchoring | piece | Contract item 32.0 aerial cable laying (€0.34/m) explicitly includes anchor devices; avoid duplicate billing as a separate item unless contract says otherwise. |
| PAJISJE ANKORUESE PËR FLET | anchoring | piece | Same scope concern as ADSS anchoring equipment; likely included in the relevant cable-laying position. |
| Hallka | infrastructure | piece | Likely cable reinforcement/accessory; needs classification as included material or separately payable position. |
| Ndërrim kahjeje kablloje | infrastructure | piece | Likely part of cable route/laying work; no exact separate contract line found. |
| Shtrënguese kablloje | infrastructure | piece | Likely included cable reinforcement; no exact separate contract line found. |
| Spirale | infrastructure | piece | Likely cable reinforcement/accessory; no exact separate contract line found. |
| Testim gypi F70 | infrastructure | m | Strong candidate item 26.1 (pipe test up to Ø70mm, €0.26/m); confirm F70 means diameter up to 70mm. |
| Testim i splitterave primar | Testim | piece | No exact contract line found; possible OTDR position 45.0 is priced per fiber (€0.63/fiber), not per splitter. Scope/unit confirmation required. |

## GPON quantity-only check

The GPON report path accepts active project positions without contract links and records quantities separately. Live approved GPON reports show KAPSE FLAT, FUNDORE, ADSS/FLET anchoring devices, and primary splitter testing with no unit price and approved value €0. These should remain quantity/material records unless the contract owner explicitly approves a separate billable line. Do not force every unlinked project position into the contract.

## Safe next action

1. Do not automatically assign prices to these 16 rows; some are intentionally quantity-only materials in GPON reports.
2. Confirm the five clear scope candidates (pipe test, FTB splitter, existing FDB intervention, box type, 72F patch panel) with the contract owner.
3. Classify reinforcement/accessory rows as included material or separate billable positions; avoid duplicate payment where contract items 32.0/44.0 already include anchors, accessories or secondary-network work.
4. Once decisions are confirmed, create a reviewed migration using the supported Supabase CLI workflow and update only the active project mappings. Keep archived projects and report snapshots unchanged.

No project-position mapping or price was changed in production during this audit.
