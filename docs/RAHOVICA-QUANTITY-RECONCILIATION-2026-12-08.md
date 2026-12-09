# Rahovica GPON – quantity reconciliation
Date: 2026-12-08
Scope: read-only Production comparison. No source rows, approved reports, project positions, expansion records, or finalization data were changed.

## Confirmed Production state

- Active project: `Rahovica`.
- Five GPON reports exist and all five are approved; one is the consolidated 13.11.2026 report.
- The finalization table contains **zero** finalization records for Rahovica. The project has not been formally finalized in `evo_gpon_finalizations`.
- The 17.11.2026 director final-sheet entries in `evo_gpon_expansion_records` match the corresponding `project_positions.planned_quantity` values. These are project-level final-sheet totals, not the same thing as the sum of the current approved report items.

## FLET 12F / FLET 2F – confirmed discrepancy

| Position | 17.11 final sheet / expansion record | Current approved report items | Difference (approved minus final) |
|---|---:|---:|---:|
| FLET 12F | 38,215 m | 36,685 m | -1,530 m |
| FLET 2F | 4,350 m | 6,680 m | +2,330 m |
| Combined | 42,565 m | 43,365 m | +800 m |

The FLET 12F final-sheet source reference is `DIRECTOR-20261117-RAHOVICA-FINAL-FLET12F`; its detail says this is the total written on the director's sheet. The final sheet records FLET 12F as 38,215 m and FLET 2F as 4,350 m.

The approved FLET 2F report items currently consist of:
- 3,000 m from MAS ORARI 03.10.2026 (2,000 + 565 + 435 m);
- 3,330 m from MAS ORARI 18.10.2026 (1,650 + 1,680 m);
- 350 m from MAS ORARI 04.10.2026.

The 3,330 m row was originally recorded as unspecified “Flat cable” and then classified as FLET 2F following a director confirmation dated 15.11.2026. The later 17.11 final sheet shows FLET 2F total 4,350 m. These two records conflict. The 1,530 m FLET 12F shortfall is therefore not proven to be a single missing report or a safe reclassification of the 3,330 m row. Do not split, move, delete, or duplicate any part of that row without the original source and director confirmation.

## Other coverage differences requiring source reconciliation

| Position | 17.11 final sheet / expansion record | Current approved report items | Note |
|---|---:|---:|---|
| FDB | 272 copë | 50 copë | Project-level final sheet total is not represented by the current approved report item total. |
| Fundore | 1,703 copë | 20 copë | Final sheet lists sixteen component quantities summing to 1,703; report rows currently total 20 under the exact FUNDORE position. |
| Spajsim | 2,264 fije | 410 fije | Final sheet total and approved report item coverage differ. |
| ADSS 72F | 3,200 m | 2,540 m | Final sheet / project-position total differs from approved report items. |

These are coverage/reconciliation differences, not automatic proof that either source is wrong. Keep project-level final-sheet totals separate from approved report-line totals until each source is matched.

## Source references inspected

- `EVO_Rahovica_Raport_Final_A4.pdf` and `EVO_Rahovica_Sasite_A4.pdf`, dated 17.11.2026: final-sheet totals.
- `Raporti_GPON_Rahovica_dy_grupet_WhatsApp.xlsx` and matching PDF: MAS ORARI rows 10.10 (1,810 m), 17.10 (3,350 m), and 18.10 (3,330 m), recorded as FLAT 12F without fiber count in that source summary.
- Current approved GPON report items in Production: FLET 12F 36,685 m; FLET 2F 6,680 m; FDB 50; FUNDORE 20; Spajsim 410.

## Safe next steps

1. Obtain/inspect the original director source photo or worksheet used for the 17.11 final sheet, not just the generated A4 transcription.
2. Confirm whether the 18.10.2026 MAS ORARI 3,330 m remains FLET 2F, was reclassified in the final sheet, or contains two different cable types. Do not infer a 1,530/1,800 split.
3. Reconcile FDB, Fundore, Spajsim, and ADSS 72F against the detailed Talinovc and MAS ORARI source lines.
4. Only after confirmation, prepare a proposed correction with before/after totals and source references. Keep the original report rows and history; no destructive overwrite or duplicate insertion.
5. Create a formal project finalization only after the owner approves the reconciled source totals.

**No Production data was modified during this reconciliation.**
