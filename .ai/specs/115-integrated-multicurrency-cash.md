# 115 — Integrated multicurrency cash

Requested by Victor on 16 December 2026. This supersedes the static-cash-only
product boundary in spec 113. No production release or production migration is
authorized. Preserve all existing investment rows, identifiers, dates, fees,
quantities, purchase terms and authentication data.

## Accepted behavior

- One user portfolio, with independent native USD, EUR and BRL cash balances.
  Display only currencies used in money movements. A zero balance with history
  remains inspectable. Do not add three empty currency cards to new portfolios.
- Settings reporting currency changes consolidated valuation, never native cash
  units or the currency charged by a trade. A BRL redemption credits BRL; a BRL
  purchase consumes BRL even when the dashboard reports USD.
- Purchases consume their native all-in payment including acquisition costs.
  Sales credit net actual proceeds once. Custody transfers and capitalized
  interest never move cash. No automatic FX conversion funds a foreign purchase.
- Insufficient cash blocks the trade atomically. Offer to add the exact missing
  amount inside the purchase workflow, with explicit user confirmation. Deposit
  and purchase are distinct records saved together, or neither is saved.
- Same-day funding precedes the linked purchase. No previous-day workaround.
  Serialize user edits and revalidate the entire affected dated balance path;
  a non-negative ending balance does not excuse a historical overdraft.
- Support explicit exchanges using actual amounts paid and received and a
  separately denominated fee. Exchange principal is internal; fee is expense.
  Changing the reporting preference never creates an exchange transaction.
- Positions keeps investment Transactions and gains a separate Cash section and
  Cash Transactions, filterable by native currency. Use existing compact layout,
  controls and mobile behavior; no sidebar or large extra Overview cards.
- Add-position Cash must route to the cash ledger, not create another investment.
  Existing static cash holdings require reconciliation, never silent deletion.

## Receipts: decision pending

The user requests editable confirmation when a scheduled bond coupon is due.
The outstanding question is whether predicted coupons/redemptions are spendable
before confirmation. Recommended: Pending confirmation is visible but is not
available cash; confirm actual payment date, gross amount, tax, fees and net.
Actual receipt must be idempotent and attributable to its security/payment.
Never charge a tax twice or treat redemption principal as income.

Existing contractual Treasury coupon observations already affect some metrics.
They must be matched/reconciled with confirmed receipts, not counted again.
Existing automatic maturity exits create a preserved withdrawal with no cash
settlement. The new path must reconcile this behavior atomically rather than
silently crediting an assumed after-tax amount.

## Existing portfolio migration

Victor confirmed both sales remained available to finance later investments.
Replay original movements chronologically in their actual payment currencies,
preserving same-day trade order. Create a migration deposit only when a purchase
would otherwise overdraw that currency, for precisely that shortfall including
recorded fees. Do not create a matching deposit for every buy when sale proceeds
are available. Do not manufacture a withdrawal to force the final cash to zero.

The read-only audit on 16 December found 96 stored investment transactions,
including two sales, with exact usable native payments in USD/EUR/BRL. The
replay proposes 93 deposits. No existing cash holding, opening adjustment or
unresolved foreign payment was found. This is a proposal, not an applied migration.

Before applying: export a private backup, fingerprint the full investment
ledger, build the deterministic deposit proposal, then under a user edit lock
re-read/fingerprint it. Refuse a changed source. Insert only new cash records,
with idempotent source links. Verify the investment fingerprint is unchanged,
all dated balances are non-negative, and every native debit/credit reconciles.
Repeat application must not duplicate deposits. Preserve a private audit report.

## Accounting and release requirements

This changes portfolio scope: cash must enter NAV, history, allocation, daily
gain, monetary gain, TWR, XIRR, Analysis and backup/restore together. Portfolio
trades become internal; external deposits/withdrawals drive portfolio funding.
Individual-security performance retains security-level flows. Cash currency
gains use dated acquisition and valuation FX. Retained sale proceeds are never a
new contribution. Changing scope must not manufacture a return at migration.

No active partial integration: do not expose spendable balances while performance
still treats the same trades as external flows, or enable writes that bypass
cash validation through corrections, liquidation, savings, bonds, undo or restore.
Extend the backup contract additively with an upgrade path for old backups.
Validate restore in an isolated schema and retain source-version compatibility.

Required coverage: USD/EUR/BRL, same-day funding, concurrent purchases, dated
edits/deletions, all supported asset entry paths, fee precision, partial/full
sales, maturity/receipt duplication, exchanges, retained proceeds, TWR funding
neutrality, cash FX gains, backup/restore and user isolation. UI verification is
user-owned. No production migration or release without explicit approval.

## Preparatory implementation

`cash-ledger.ts` provides exact native replay, overdraft errors, migration
shortfall planning and explicit exchange legs. `investment-cash.ts` recovers
fee-inclusive native trades and bond payments without current FX or BRL storage
rounding. Unknown foreign amounts and unresolved legacy cash/opening holdings
fail closed. `scripts/audit-cash-migration.ts` is read-only and prints only counts;
an optional private report is created exclusively with permissions 0600.
These modules are not connected to active writes or displayed portfolio metrics.
