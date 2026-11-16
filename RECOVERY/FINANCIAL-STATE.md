# EvoNetwork finance state at recovery snapshot

Confirmed catalogue corrections applied to the live catalogue:
- fdb: 10.00 EUR / copë
- splaisime: 1.50 EUR / fibër
- 2.flet 12f: unit metër, price 0.34 EUR
- shtrirja e kabllos flet 12f: unit metër, price 0.34 EUR

These updates affect catalogue values for new reports; previously submitted report-item unit_price snapshots were not changed.

LOT 4 authoritative labour tariff implementation (2026-11-16):
- Active ENMS work catalogue contains exactly 67 positions from “Punët ndërtimore dhe profesionale” in “Pershkrimi i Cmimit_Pjesa-LOT 4- Ferizaj.xlsx”.
- All 67 active positions have an approved unit price; no active position is unpriced.
- Source-category quantity × unit-price total: 780,765.50 EUR (with VAT, as supplied in the source workbook).
- The 121 material rows from the original 188-row LOT 4 source catalogue are excluded from the active work catalogue and from project-import UI. Historical rows and report price snapshots are retained; older work positions remain inactive rather than deleted.
- LOT 4 project import and admin catalogue preview must filter strictly to category “Punët ndërtimore dhe profesionale”. Do not import “Materiali”.
- Material procurement prices remain separate from labour/revenue tariffs and must not be overwritten by LOT 4 work prices.
- Finance rules to preserve: VAT 18/118, agreement deduction 20%, operating expense 500 EUR per workday, 5 workdays/week, monthly rent 300 EUR. Keep customer Drop separate from primary network extension and do not include optical dB/dBm measurements in financial calculations.
