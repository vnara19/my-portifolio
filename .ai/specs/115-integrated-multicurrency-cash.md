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

## Confirmed receipt behavior

Victor confirmed on 16 December: projections are Pending confirmation and are
never spendable. The confirmation form has only actual received amount and date,
prefilled from reliable contractual information when available. The user can
adjust either. Do not ask for separate gross amount, tax or fee inputs. Record
actual net receipt once, attributed to the scheduled security/payment. Redemption
principal is not income. Missing reliable projected amounts remain blank.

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

## Implementation and activation status

The full cash path is implemented behind the additive schema and per-user cash
book. Legacy portfolios remain usable before activation. Entry forms retain their
existing investment fields. An insufficient-cash modal follows submission, with
editable prefilled date/amount and Cancel/Add. The failed first attempt rolls back;
explicit Add authorizes a second atomic deposit-plus-purchase attempt. Increased
funding leaves cash available; insufficient or late funding remains blocked.

Cash balances, separate native transactions, payment confirmation, currency
exchanges, NAV/allocation, monetary gain, TWR/XIRR, Analysis, CSV and version-6 JSON
backup are connected. Version-5 restore retains legacy scope until reconciliation.
Generated Prisma metadata/connection identity invalidate stale client reuse.

The local production build passed. Financial/unit checks and disposable-schema
integration checks cover rollback, same-day funding, concurrent spending, undo,
receipt cost recovery, duplicate confirmation and backup remapping. User owns
visual testing; no portfolio browser visual testing was run.

Activation completed in development on 17 December 2026. The user authorized the
official Neon CLI OAuth flow without computer control. Read-only Neon API metadata
identified endpoint `ep-polished-surf-b6kte70u` as branch `development` in project
`my-portifolio`; production is a different endpoint. This resolved the earlier
automatic approval review's environment-identity blocker. Private backups were
saved before the schema migration and before funding. The additive migration and
93 deposits were applied with the independently verified endpoint pinned and all
96 investment transactions fingerprinted unchanged. Cash schema, book, native
balances, Positions reads and version-6 export/preview are active locally.
No Preview/Production deployment or production migration was performed.

## Cash history and notifications — 17 December 2026

Cash history displays only explicit money movements, with exact native deposit
and withdrawal totals respecting the currency filter. Deposits, withdrawals and
exchanges have edit/delete controls; corrections are user-scoped, revision-checked,
serialized with investment edits and validated against every dated cash balance.
Linked investment receipts cannot be changed in isolation. No original investment
transaction is edited or deleted by a cash correction. Error dates display
DD/MM/YYYY without changing stored ISO dates.

Pending receipts moved from the bottom of Positions into Notifications in the
profile menu, available on all pages with a red dot while receipts remain pending.
The confirmation form still asks only for actual net amount and date. Notifications
are request-deduplicated and streamed without blocking the main page; no invented
login notifications or additional background polling is introduced.

The read-only funding audit verified all 93 stored deposits against their original
dated, fee-inclusive shortfalls. Of 96 investment movements, 94 are buys and two
are sales; retained sale proceeds fully fund one buy without a new deposit.
