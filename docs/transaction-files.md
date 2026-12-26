# Transaction files

Upload and Download live beside the Holdings / Transactions primary tabs, on the
right, and appear only while Transactions is selected. Settings no longer repeats
the transaction export action. The existing JSON backup API and historical backup
contracts remain unchanged.

## Format

Downloads use `portfolio-YYYY-MM-DD.csv`; the example uses `portfolio-example.csv`.
CSV uses UTF-8, comma separators, RFC 4180 quoting and an optional BOM. XLSX uses a
Transactions worksheet, or the first worksheet. Public downloads and examples
have exactly seven English protocol headers, independently of display language:

| Header | Meaning |
| --- | --- |
| Symbol | Asset alias/ticker plus settlement currency, e.g. AAPL/USD or My CDB/BRL; cash uses $CASH:USD; conversion uses $CASH:USD>EUR |
| Side | Buy, Sell, Deposit, Withdrawal, Taxes and Fees, Conversion, Dividend, Coupon or Redemption |
| Qty | Security units for trades; cash amount for funding and receipts; amount sold for conversions |
| Fill Price | Native unit price for trades; 1 for cash/receipts; exact amount received for conversions |
| Commission | Native trade/conversion fee; a conversion fee in another currency carries a suffix, e.g. 0.25 BRL |
| Closing Time | YYYY-MM-DD, optionally with a UTC execution time |
| Notes | Free-form user note, with exceptional round-trip details only when needed |

The first six headers are required; Notes may be omitted on input. A conversion's
Fill Price is its received amount, not a rounded exchange-rate multiplier. This
keeps both cash legs exact. Buy settlement is quantity times price plus commission;
Sell settlement subtracts commission. Only the resulting cash settlement rounds
to the existing two-decimal ledger precision; quantity and execution price retain
their original precision. CSV decimal strings stay exact. Excel numeric cells
remain subject to spreadsheet precision, so long decimals should use text cells.

Each asset's settlement currency is carried in Symbol rather than an extra column.
An unqualified asset symbol with unknown currency remains pending for completion;
no provider lookup or default USD is silently assumed. Cash/receipt quantities
are normalized to actual amounts before entering the existing financial services.
Specific bank-debt and bond purchase terms are still completed in the preview.

A different scheduled payment date, a non-default account or an actual settlement
that cannot be reconstructed from the recorded fill is retained in a versioned
`[Portfolio:{...}]` suffix in Notes, only for the affected rows. It contains no
database identifiers. The parser separates these details from the user's note,
validates a strict allowlist and passes ordinary fields to the existing services.
Literal user notes resembling that suffix are escaped and restored unchanged.
Normal example transactions need no such suffix. This avoids extra columns without
silently dropping contract dates, account context or legacy settlement precision.

Older nine/fifteen-column portfolio files remain accepted through the same parser;
they are no longer emitted publicly. Their Currency, Amount, conversion fields and
optional owned Transaction IDs retain their previous validation and meaning.
The existing JSON backup format is unchanged.

The example contains common investment and cash movements without arbitrary
contract columns. Its aliases are examples, not provider-verified instruments.
New assets are completed or matched in the preview using the existing creation
forms. Fixed-income terms, maturity, coupon rules and verified listing identity
remain subject to the same domain validation as normal entry. Historical fixed
income may mature before today, provided purchase precedes maturity. Unsupported
provider listings remain pending rather than receiving invented quotes or terms.

## Preview and confirmation

Files are read in the browser, up to 25 MB and 5,000 rows per batch. XLSX formulas,
links and non-value cells are rejected; declared decompressed size is bounded.
Only selected normalized rows reach the authenticated server. Requests over 4 MB
ask the user to select a smaller batch. No temporary file or persistent draft is
created. Missing assets can be completed in the preview; individual rows or whole
asset groups can be excluded and restored before confirmation.

Review runs the existing investment/cash services inside a user-scoped transaction
and rolls back every write, including created assets and reporting months. The
outer import owns rollback and the final full cash replay; per-row private undo
snapshots are not generated. Dated public FX requests are deduplicated only inside
that operation, without changing ordinary freshness or retry rules. A signed,
user-bound, 15-minute proof covers the exact plan and original portfolio state.
Confirmation checks both again under the same advisory locks. Changed input,
stale portfolio state, disabled currencies, overselling or negative dated cash
balances reject the entire batch. Nothing is silently partially imported.

Append skips unchanged owned Transaction IDs from legacy files and rejects
conflicting or unavailable IDs. Rows without IDs are new events in append mode;
identical economic trades are not assumed to be duplicates. This preserves
legitimate repeated fills. In replacement mode, the server matches exact public
download rows against the user's current records as a multiset, preserving each
original at most once without exposing database identifiers. Changed or unmatched
rows undergo ordinary import validation. IDs from another portfolio must be
cleared and its asset details completed or matched before importing as new history.

Replace requires a second explicit confirmation in the preview and offers a link
to download the current JSON backup first. It replaces the dated transaction
history and removes excluded assets from positions, while preserving account,
asset, target and authentication records. Included existing assets must carry
all their exported rows, including both sides of any custody transfer. Their
owned original records, captured FX, notes, allocations and valuation snapshots
are reused exactly. Complete existing histories round-trip without recalculating
historical gains or flattening contract-specific receipt adjustments. Partial new
files still undergo the full normal balance and quantity validation.

Deposits, withdrawals, expenses, conversions, net dividends, contract coupons and
redemptions all use the shared cash ledger. Reporting currency does not create
an exchange, and an income receipt does not become an extra contribution.
Automatic accrual summaries are excluded from exports. Legacy opening balances,
capitalized income, automatic maturity and custody transfers can be restored by
unchanged owned IDs rather than reconstructed as fictional market executions.

## Verification

`tests/unit/transaction-file.test.ts`, `transactions-csv.test.ts` and
`transaction-file-controls.test.tsx` cover CSV/XLSX parsing, precision, invalid input,
non-evaluation of formulas, exports and the primary-tab action placement.

Run `DOTENV_CONFIG_PATH=.env.docker node --import tsx scripts/test-transaction-import.ts`
with the project's pinned runtime. The script refuses non-loopback connections
and ports other than Docker 5433, creates a disposable schema and removes only
that schema. It exercises rollback, ownership, signed proofs, append/replacement,
all offered asset families, coupons, partial sales, mature bonds, redemptions and
portable reconstruction. It never writes to the actual development portfolio.
