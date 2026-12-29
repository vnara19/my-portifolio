# Transaction import preview — 27 December 2026

## Changes

- Upload and Download remain visible beside Holdings / Transactions in both views.
- Empty cash shows zero for each enabled currency. No empty-balance sentence is rendered.
- Trades and dividends use matching card typography, padding and vertical alignment. Browser measurements confirmed the cards share the same top and 54px height.
- The import preview shows asset/transaction totals, optional collapsed asset selection and only unresolved details. The full spreadsheet and Status column were removed, together with the obsolete row-table component.
- New listed/crypto identities are verified automatically through the existing provider and signed-proof flow. Public metadata lookups run with at most three workers and are bounded per request; identification creates no financial records.
- Exchange-qualified identities select the corresponding lookup market. São Paulo exchange names normalize accents. Standard crypto symbols use exact established provider IDs; ambiguous alternatives and unsupported venues require review.
- First purchases are selected chronologically. Recognized assets supply their trade currencies and classifications. Contract details, mismatched venues/currencies, missing fees, invalid execution values and unresolved identities remain actionable exceptions.
- Required corrections appear in red with only the relevant fields. Corrections preserve verified asset metadata and recalculate trade totals while retaining quantity precision.
- Removing an unresolved asset excludes its transactions from the proposed import; excluded selections can be restored. Final dry-run validation and explicit confirmation remain required.
- Export attachment names use the selected portfolio name and date, without a Transactions suffix.

## Verification

- Integrated browser, portfolio `test`: AAPL, VOO and BTC identified automatically; a CDB requested contract details. Excluding that CDB produced a successful five-transaction dry run.
- A missing AAPL commission showed only a red commission field. Entering 0 cleared the exception and passed two-transaction validation without recataloging Apple.
- Complete fictional history: 27 assets / 400 transactions detected. Fourteen listed/crypto assets completed automatically; only thirteen fixed-income contracts requested details. Excluding those contracts in the preview produced a successful dry run of 357 transactions.
- No final import confirmation was submitted in either user portfolio. `My Portfolio` and `test` were preserved; the browser was reset to empty Holdings in `test` with USD/EUR/BRL zero cash.
- Docker disposable-schema regression passed for dry-run rollback, owner and portfolio isolation, all supported transaction families, full-history replacement, compact CSV round trips, and automatic asset preparation followed by confirmed import.
- Unit coverage includes venue mapping, earliest-purchase selection, missing fees, ambiguous listings/coins, fixed-income exceptions, safe attachment naming, quantity precision, empty cash and control placement.
- Corrected an unrelated unit fixture that assumed yesterday was a business day; the official Treasury fallback correctly skips weekends.

Only local Docker and temporary test schemas were used for private records. Neon and Vercel were not changed.
