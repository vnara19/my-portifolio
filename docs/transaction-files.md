# Transaction files

Upload and Download live beside the Holdings / Transactions primary tabs, on the
right, and appear only while Transactions is selected. Settings no longer repeats
the transaction export action. The existing JSON backup API and historical backup
contracts remain unchanged.

## Format

Downloads use `portfolio-YYYY-MM-DD.csv`; the example uses `portfolio-example.csv`.
The public sheet contains the first nine columns below. Transaction ID is excluded.
Conversion columns appear only when populated, Scheduled Date only when it differs
from the receipt date, and Account only when a named account other than Main is
present. Cash movements use `CASH:USD`, `CASH:EUR` or `CASH:BRL` in Symbol and leave
Currency blank; the parser restores the explicit cash currency before validation.
Currency stays explicit for investments and receipts, and Amount keeps actual
cash settlement rather than inferring it from a rounded displayed unit price.
Older full-format files, including their identifiers, remain accepted.


CSV uses UTF-8, comma separators, RFC 4180 quoting and an optional BOM. XLSX uses a
Transactions worksheet, or the first worksheet. Both share the following English
protocol headers, independently of the account's display language:

| Header | Meaning |
| --- | --- |
| Symbol | Listing ticker or an asset alias to resolve in the preview; blank or the currency code for cash |
| Side | Buy, Sell, Deposit, Withdrawal, Taxes and Fees, Conversion, Dividend, Coupon or Redemption |
| Qty | Security units for trades; contract-based withdrawals may omit quantity |
| Fill Price | Native execution price for market trades, or recorded cost per security for nonquoted purchases |
| Commission | Native trade fee; conversion fees use Fee Currency |
| Closing Time | YYYY-MM-DD, optionally with an execution time |
| Currency | USD, EUR or BRL; crypto trades use USD |
| Amount | Positive total paid, net sale proceeds or actual cash receipt in Currency |
| Notes | Free-form user note |
| To Currency | Currency received in a conversion |
| To Amount | Actual amount received in a conversion |
| Fee Currency | Explicit conversion fee currency |
| Scheduled Date | Contractual payment date for coupons or redemptions, when different from receipt date |
| Transaction ID | Legacy full-format input only; not included in public downloads |
| Account | Existing account name or ID; blank uses Main; cash leaves it blank |

The first nine headers are required; optional headers may be omitted. Numbers use
plain decimal notation without currency symbols or grouping. Spreadsheet numeric
cells are limited by Excel's own precision; use text cells for long quantities or
prices. CSV keeps original decimal strings. The interface may round prices for
readability while stored fills and file values retain their precision. Legacy
Brazilian decimal input remains accepted in editable preview number fields.

Buy amounts include commission; Sell amounts are net of commission. Deposits,
withdrawals, cash expenses and income use Amount rather than overloading Qty.
A conversion is one row with both currencies and both amounts, never an inferred
exchange rate or unrelated debit/credit rows. Fixed-income purchases use the actual
total paid, including interest and fees, and leave Commission blank. Separate cash
expenses use Taxes and Fees. Dividends use the net actual receipt. Contract fees
and tax schedules are not guessed from a ticker or country.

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
