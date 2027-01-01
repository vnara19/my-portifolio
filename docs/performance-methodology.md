# Performance methodology

## Money and reporting

Transaction execution price, quantity, commission and acquisition FX remain
unchanged. Canonical trade notes recover original precision only when their
quantity, price and rounded payment reconcile with the stored ledger. Otherwise
the stored values remain authoritative. Current FX never replaces acquisition FX.

Settings selects USD, EUR or BRL for portfolio monetary gains, daily TWR,
XIRR and Analysis, using dated acquisition/flow FX and dated current valuation FX.
Asset pages retain native reporting. Legacy EUR-reference audit results below
retain their original scope and are not restated. Integrated cash books include
native cash in portfolio NAV; legacy backups without a cash book retain their
investments-only scope until explicitly reconciled.

Open gain equals value minus open principal, excluding acquisition commission.
Commission is realized expense once, including on open purchases. Sales remove
proportional average principal and use proceeds after commission. Total monetary
gain is realized plus unrealized, computed before final display rounding. The
realized percentage is realized result divided by recorded funded capital; it is
not a second TWR calculation. The unrealized percentage uses remaining principal.

## Daily time-weighted return

The portfolio holds daily ending values and dated investment transactions, not
intraday valuations immediately before every trade. Use one explicit daily
convention: inflows at the beginning, outflows at the end. For each day:

`factor = (ending NAV + gross outflows) / (previous NAV + gross inflows)`

Link the daily factors multiplicatively. Purchases include commission in funding;
sale/redemption proceeds are net of recorded fees. Paid income is an outflow
because it leaves the tracked holdings; capitalized income stays in valuation.
Same-day purchases and redemptions retain both gross sides, even with zero net
funding. The funded first day includes its actual change and fees. A first value
with no funding is a baseline, not an inferred purchase. A zero balance and later
re-entry do not manufacture a loss or reset historical performance.

Missing prices/FX, inconsistent gross/net funding, nonfinite inputs, negative
values, and duplicate or nonchronological observations invalidate the linked
return. Large legitimate purchases must not produce an impossible negative
pre-funding NAV. The chart and summary share this function and reference currency.

This convention is documented by the
[Portfolio Performance manual](https://help.portfolio-performance.info/en/concepts/performance/time-weighted/).
It is a daily timing convention, not a claim of intraday measurement or identical
TradingView output. TradingView uses its own
[cash-flow periods](https://www.tradingview.com/support/solutions/43000756023-portfolio-summary-total-and-realized-gain/).

## XIRR and comparison

XIRR uses dated funding as negative cash flows, actual outward proceeds as positive
flows and ending NAV as the final receipt. Acquisition commission belongs to
funding once. Calendar days use a 365-day year; no CAGR of TWR is substituted.
Ambiguous roots are rejected. It does not require identical intermediate daily
valuations, only complete funding and ending value.

The default benchmark is S&P 500 Total Return with reinvested distributions.
Settings also offers gross 100% CDI (BCB SGS 12) and unremunerated USD cash.
CDI requires BRL to remain enabled. Each benchmark level is converted from its
native currency to the selected USD/EUR/BRL reporting currency at each observation
date before return calculation. USD cash therefore has zero return in USD and
a currency return in EUR/BRL. A zero-variance reference has unavailable beta,
not an invented zero or one. Missing history remains unavailable.

CDI compounds daily percentage factors once per published business session.
The index value on a date incorporates the previous session’s overnight rate,
following the B3 DI index convention; weekends do not introduce extra factors.
Public history is cached for one hour and requests use two bounded five-year
windows. Historical FX fills missing reference coverage without changing any
stored trade FX. Benchmark selection does not change portfolio NAV or gains. Its initial quote is
the closing observation before the first funded day's return, matching the
portfolio boundary. If this boundary precedes stored acquisition FX, the missing
reference observations are fetched from the ECB source without replacing stored
transaction rates. Calendar windows default to All; a selected chart range
windows the cumulative series without changing its accounting reference.

Monthly asset returns use Modified Dietz with dated flow weights, not the
portfolio's daily TWR. Absolute balance changes include funding; investment
changes remove it. These quantities have different denominators and must not be
added or interpreted as interchangeable returns.

## Verification on 2026-11-01

A separate read-only replay parsed all 67 source CSV buys and rebuilt six holdings
through 2026-10-31 over 908 observations. It did not call the application's TWR
function. Independent TWR was 73.86076832097484%, versus 73.86076832097504% in the
application. No daily value or flow exceeded EUR 0.03 NAV / EUR 0.01 funding audit
tolerances. XIRR was 8.784809419033289%; independently evaluated NPV residual was
less than EUR 0.000001. The replay changed no financial records.

Historical selection excludes subsequent reporting months. Reconstructed daily
valuations take precedence over older stored monthly snapshots when complete;
monthly snapshots remain a fallback for holdings without daily coverage. Completed-month
Overview totals, gains and Positions use the same confirmed closing prices in a
read-only valuation projection; stored transactions and snapshots are not rewritten.

Two ambiguous Yahoo EUR closes on 2025-10-24 are excluded by exact fingerprint
(UETW.DE and EGLN.L). Their original records were preserved privately before
removing those public quote observations from development. The gold figure also
appears as the issuer's USD NAV, while the UETW figure repeats across differently
denominated listings without volume. An exact replacement EUR close was not
verified. Valuation uses the preceding valid observation with its actual date;
it does not invent a replacement close. Corrected provider observations are
accepted if they no longer match the rejected fingerprint. The official gold
listing and NAV reference is
[iShares Physical Gold ETC](https://www.ishares.com/uk/individual/en/products/258441/ishares-physical-gold-etc-fund?siteEntryPassthrough=true).

Tests also exercise first-day fees, large inflows, gross same-day turnover, partial
sales, complete liquidation, re-entry, loss, average cost, native execution
precision, historical FX, missing data and an independently constructed
units/price path. Matching these calculations does not establish identical
TradingView source prices, FX fixes or cash-flow timing. No output is tuned to a
target return percentage.

## Analysis: individual holding risk and return — 10 December 2026

Risk vs. Return includes Portfolio, the selected benchmark and the assets still held in the
selected reporting month. Multiple accounts for one asset share one point;
fully sold assets are excluded. Changing Settings reporting currency rebuilds
asset values and external flows in USD, EUR or BRL using dated valuation FX and
the existing acquisition/execution FX rules. Fees, paid distributions, gross
same-day purchases/sales, bank accrual and Treasury valuations use the same
sources and conventions as the portfolio TWR reconstruction. These asset TWR
series are distinct from the existing Modified Dietz asset-page monthly returns.

The scatter uses completed monthly TWRs, geometrically annualized by
`(product(1 + monthly return)^(12 / month count) - 1)`, and sample monthly
standard deviation times `sqrt(12)`. Fixed periods require their full history;
at least two contiguous completed months with valid portfolio/asset and benchmark
observations are required. YTD uses the displayed year. All uses each series'
available completed history, so inception dates may differ. Partial months and
future observations are excluded. Missing prices, historical FX, ambiguous
transfers or unreconciled quantities remain unavailable, never zero estimates.
Aggregate portfolio snapshots cannot fill an individual asset's missing price.
Treasury non-boundary gaps retain the existing boundary-based coverage convention.

Asset histories are collected during the same bulk read and reconstruction as
the portfolio. Only the six period summaries reach the client, not every asset's
daily history. The existing portfolio-only path remains available to other pages.
The Risk vs. Return legend retains unavailable holdings with no plotted
point; this section is chart-only. Hover shows annualized return/risk; clicking a point or its keyboard-accessible
legend button selects its details. Colors use an ordered vivid palette with distinct entries before neighboring shades;
assignment is deterministic by asset ID for the same set of holdings and does not
change with period, currency or legend order. Adding/removing holdings can reassign
palette slots. Portfolio teal and benchmark gray remain reserved. The empty chart
centers “Not enough data for this period.” in muted text. Other analysis charts
retain their scope. Trailing Returns now shares Monthly Returns' signed cell
backgrounds without changing its calculations.

Validation: 45 targeted unit tests, targeted ESLint and TypeScript checks passed.
Tests include independent geometric-return/sample-risk controls in USD/EUR/BRL,
fees and gross same-day flows, missing FX/valuations, incomplete periods,
future-data exclusion, stable asset identities/colors, and the shared bank and
indexed/conventional Treasury calculation suites. User performs visual testing.

## Individual position chart returns — 11 December 2026

The individual position chart reconstructs position NAV for every period
from daily prices and the selected scope's transaction quantities. It uses the
asset page's existing native currency and historically converted transaction
amounts, independently of the portfolio reporting-currency preference. Settings'
reporting currency continues to govern portfolio/Analysis metrics and the gain
composition; this change does not relabel native prices as reporting prices.
Provider-native daily prices are used directly only after verifying their currency.
For Treasury contracts, per-bond prices are divided by face value to match the
ledger's nominal quantity. Paid contractual distributions enter outward flows;
funding includes purchase commission and sales use recorded proceeds.

Daily TWR uses the common inflow-at-start/outflow-at-end convention. The point
at the selected boundary is a baseline whose movements are not applied twice.
1M is exactly 30 days; 3M/6M/1Y use calendar boundaries. YTD starts from
December 31 to include January 1. All starts the day before the first transaction
to include first-day investment results and fees. Dates after the selected as-of day are excluded. Inactive
zero-unit days remain zero NAV, not missing prices. Remaining Invested amount
uses proportional average cost after withdrawals. Unknown transfers or money,
missing/stale prices, overselling or unreconciled final units invalidate the result.
All period percentages in this chart now share daily TWR. When only monthly NAV
snapshots exist, their values remain visible, but their Modified Dietz returns
are not used as substitutes for daily TWR.
Quote-only charts show daily market prices, not returns or a synthetic smooth curve.
Provider sources and reference times can differ from TradingView/CoinMarketCap.

Validation: targeted tests cover independent USD/EUR/BRL controls
for daily NAV and TWR with changing FX, purchase/sale fees and partial sales,
missing boundaries and FX, sparse monthly history, future-data exclusion,
Treasury per-bond scaling, native currency validation, and shared Treasury tests.
Additional controls verify zero TWR across all six periods despite large
contributions/withdrawals, first-day fees in All and portfolio-relative quote
windows. TypeScript and targeted ESLint passed. Visual checks remain user-owned.

Quote-chart All is portfolio-relative: show at most 30 days before the first
recorded transaction in that asset, not the public listing's inception. This
window affects display and payload only; it does not delete quotes or trim the
shared market-statistics cache. The quote badge says Price change because it
measures the asset's market-price movement, not cash-flow-adjusted TWR. Monetary
gains, XIRR, price returns and existing Modified Dietz figures elsewhere remain
distinct metrics; this change does not convert the entire application's financial
statistics into TWR.

## Scatter calculation cost — 13 December 2026

Risk vs. Return no longer has a table view or eager portfolio summaries used only
by that view. Portfolio/benchmark and individual-asset scatter summaries call a
shared lightweight calculation for geometric annualized return and sample
annualized risk. Completed-month selection, paired-history requirements and
missing-data boundaries are shared with the full quantitative suite. Drawdown,
CAPM, capture and risk-free ratios are still calculated in the quantitative
metrics section where they are displayed, rather than discarded per scatter
period/asset. Volatility computes only its active Chart or Table view.
Parity controls compare lightweight and full statistics across every period,
missing months and currency-converted fixtures. No financial formulas or FX
conventions change as part of this performance cleanup.

## Individual holdings in Drawdown — 13 December 2026

The optional asset lines use the same dated reporting-currency TWR histories as
Risk vs. Return, not balance changes or native prices compared against a foreign-
currency benchmark. The server normalizes linked TWR into wealth with an initial
level of 1, including a virtual pre-funding baseline when applicable. Portfolio
and assets share the same peak/reset logic for YTD, 1Y, 3Y, 5Y, 10Y and All.
Full selected-period history remains required; All uses each series' available
inception. Missing historical prices/FX propagate as unavailable, and future
observations are excluded. Table maximum drawdown is the most negative point of
the corresponding complete chart curve, not its final value.

Only Portfolio/benchmark are initially plotted; legend toggles do not affect the
table, which includes all currently held assets in every period. Asset colors
come from the same Risk vs. Return metadata. Normalized wealth curves are reused
from existing bulk Analysis data rather than issuing per-asset queries. Fourteen
targeted tests cover dated USD/EUR/BRL conversion, funding-neutral peaks, sales,
peak reset, deepest-vs-final losses, missing coverage, future-data exclusion,
current-holding identities/colors and existing portfolio drawdown behavior.
Visual review remains user-owned.

The Drawdown legend is fully expanded and wraps compactly without internal
scrolling or truncated labels. Enabling a legend item shows its name and two
separate values below: drawdown at the selected period's end and the maximum
(deepest) drawdown inside that period. These reuse the same curve/max helpers as
the chart and table, with missing history remaining unavailable. Individual asset details remain pinned while enabled; disabling an asset clears
its inspection. Portfolio/benchmark details are transient mouse/keyboard previews
or separately toggled via the touch information buttons. Line visibility and
baseline detail previews are independent. No performance or FX formulas change.

## Individual holdings in Volatility — 13 December 2026

Individual asset lines reuse normalized wealth in the current Settings reporting
currency. Daily returns are sampled on the same actual selected-benchmark sessions as the
portfolio: weekend moves accumulate into the next common session. Drawdown's
virtual pre-funding point is excluded so the first actual observation matches
the established portfolio volatility boundary. The line uses sample standard
deviation of 21 session returns times sqrt(252); the table uses the same sample
formula across all returns in each full selected period. Short 1Y/3Y/5Y/10Y
histories remain unavailable, never substituted with All. Missing prices/FX and
invalid returns invalidate dependent windows; future data is excluded.

Volatility and Drawdown now share the legend/inspection interaction component.
Volatility's footer distinguishes the final rolling point from the full-period
value, so the latter agrees with its table rather than being presented as the
same measurement. All holdings and their shared Risk vs. Return colors appear
in Table regardless of selected lines. Twenty targeted tests cover unchanged
portfolio drawdown/volatility behavior, independent USD/EUR/BRL controls, funding,
initial fees, normalized wealth reuse, missing coverage and period boundaries.
Mouse/touch and visual verification remain user-owned.


## Integrated cash scope — 16 December 2026

For an active cash book, the same daily TWR equation applies to investment value
plus native cash converted at dated valuation references. Purchases, sales,
confirmed coupons, redemptions and FX exchanges are internal. Only actual cash
deposits and withdrawals provide the portfolio's gross external flows. Individual
security TWR retains trade and distribution flows; no cash flow is removed from
an individual asset simply because it is internal to the aggregate portfolio.
Cash-only funding and withdrawal dates are mandatory observation boundaries.
XIRR consumes these same portfolio flows and total terminal value.

Cash balances never change denomination when Settings changes. External cash
movements preserve captured USD/EUR reference rates. Linked investment cash
payments preserve their original execution/reference conventions, so monetary
cash FX attribution cancels storage-bridge differences rather than creating a
second acquisition cost. Cash FX uses average cost on spending/conversion;
remaining currency gains are unrealized. FX principal spread and separately
recorded fees affect gain exactly once. Missing FX remains unavailable.

Forecast coupons are not actual income or spendable cash. User-confirmed net
amount/date are recorded once, without inferred personal tax. Pending maturity
principal remains a holding receivable until receipt confirmation; the confirmed
net proceeds then move to cash. Acquired bond interest is recovered from cost
once, and later cost-valued snapshots reflect that recovery. No historical deposit
is fabricated on receipt or reinvestment. Confirmations are idempotent and backups
preserve the same economic identity after IDs are remapped.

The private migration covers 96 investment transactions (94 buys and two sales)
with 93 native deposits, reusing existing sale proceeds. One buy needs no new
deposit at all. It changes no investment ledger row. Cash was activated in the
independently verified Neon development branch on 17 December 2026; no production
migration was applied. All 93 deposits were subsequently compared against the
exact fee-inclusive native shortfall proposal and all dated balances replayed.

Correcting or deleting an external cash record changes the actual funding flows,
NAV and return calculations consistently. A correction cannot leave a historical
overdraft. Same-date amount edits retain the captured FX references; a date
correction uses that date's reference rates. Stale concurrent edits are rejected.
Cash-history deposit/withdrawal totals are summed independently in native currency;
coupons, redemptions and FX legs are not personal deposits or withdrawals.
Financial write tests use only disposable isolated schemas, including funding
rollback, undo, same-day spending, concurrent edits, receipt confirmation and
backup restore.

### Manual stock/fund dividends

Only the user-confirmed net received amount is income. A manual dividend creates
one zero-unit INCOME and a linked native cash credit atomically; the credit is
internal, never a personal deposit. Portfolio TWR/XIRR therefore includes receipt
cash once; an ex-dividend price decline offset by cash does not invent a loss.
Individual-security returns continue to recognize the distribution outflow.
Total dividends and realized income use captured payment-date USD/EUR/BRL FX,
while subsequent FX on retained cash is separate cash gain. Native amount-only
corrections retain that FX; changing currency/date captures the new payment
references. Edit/delete must preserve every dated cash balance, including later
reinvestment. Missing rates remain unavailable rather than estimated.

Enabled-currency preferences never redenominate cash, alter acquisition FX or
perform exchanges. Recorded conversions retain actual amounts paid/received and
separate fees; both currency principals are internal flows. FX spread and fees
remain P&L, not personal funding. Visibility preferences cannot remove a currency
with assets or history and are validated under the portfolio edit lock.

## Financial audit, 19 December 2026

The independent asset-volatility replay checked 5,244 plotted values per reporting
currency. RendA+ 2065 on 27 October 2026 reproduces 234.515840856713% in USD,
235.665628703815% in EUR and 199.643734091169% in BRL. This is sample standard
deviation of 21 session returns annualized by sqrt(252), not a 234% price move.
The large October changes agree with the Treasury's public CSV. Three smaller
November stored-price differences were observed against the current origin; no
historical quote or transaction was rewritten during the audit.

The audit also identified a missing cash-FX component in the realized-profit chart
history. The card already included cash realization. The chart now combines it
on each cash event date, using dated operation FX and average cost, so chart and
card share the same portfolio perimeter. Investment transaction rows are unchanged.

## Verified coupon calendars — 20 December 2026

A broker's next coupon date plus a regular fixed frequency establishes the nominal
payment cycle, independently of maturity. It does not establish a holiday-adjusted
bank credit date, a day-count convention, tax withholding or a callable bond's
survival until maturity. Never move a coupon to month-end to match an unrelated
estimate. Issuer-specific early redemption and final irregular interest remain
outside a regular cycle unless separately confirmed.

An explicit `paymentSchedule` may now contain `amountPer1000: null`: its date is
known while its amount is unavailable. Notifications still require actual manual
receipt confirmation; unavailable amounts are not zero and never create cash.
The bond detail omits an unverifiable gross gain calculation when a scheduled
amount is unknown. Existing numeric schedules and regular coupon calculations
retain their meaning. JSON contract storage and backup round trips preserve the
nullable entries without renaming fields or changing historical formats.

The development-only verified-calendar update validates the owner's supplied next
date against the nominal cycle, preserves all historical entitlement identities,
and fingerprints all trade/cash records plus current pending receipts. It changes
only coupon scheduling terms. The purchase form and acquisition-interest amounts
are unchanged; purchase-interest discrepancies require a separate owner review.

Manual cash taxes and fees are portfolio expenses rather than external withdrawals.
Their negative native cash leg reduces NAV and TWR and releases the average-cost
cash basis. Cash realized P&L recognizes the expense once at its captured dated FX,
in addition to any FX gain/loss on the units spent. External funding totals remain
limited to deposits and withdrawals; no expense is attributed to an individual
holding without an explicit investment linkage.


### Native trade settlement precision

New manually recorded trades round the all-in native settlement (quantity times
execution price, plus purchase fees or minus sale fees) once to two decimal
places, half up, before dated FX conversion. Exact quantities, execution prices
and fee inputs remain available. Canonical notes mark cent-rounded settlements;
legacy notes retain their original sub-cent amounts through replay and restore.
Funding requests round any remaining shortfall upward to a whole cent, so a
legacy fractional-cent balance cannot make the proposed deposit insufficient.
No existing transactions or migration deposits are rewritten.

## Holding distribution and fee columns

Optional Position columns expose confirmed dividends and recorded purchase/sale
commissions, through the selected valuation month. Dividend receipts exclude bond
coupons and capitalized income. Both reporting and native values reuse the same
movement conversion and captured receipt FX as the gain calculations. Commissions
are only known when the canonical execution breakdown reconciles with the stored
ledger. Missing breakdowns or dated FX remain unavailable, rather than estimating
fees from payment differences. These totals do not change cost basis, NAV or P&L.

## Irish pension reference-band estimate

Personal regular contributions and AVCs consume one age/income allowance across
recorded Irish plans; employer contributions do not consume that personal limit.
The tax-saving card calculates the difference between progressive Income Tax on
eligible annual earnings before and after the eligible personal contribution.
It is an estimate using the single-person band, before personal tax credits;
it is not a confirmed refund or total tax liability and excludes USC/PRSI relief.

The year-indexed single-person standard bands are €44,000 for 2026 and €46,500 from
1 January 2027. Unknown years return unavailable instead of carrying a band forward.
These are Income Tax bands, not the age-related pension contribution percentages
or the €115,000 earnings ceiling. Rules are explicitly versioned in code and need
review against official changes; no unattended tax-rule scraper is installed.

Sources checked on 29 December 2026:
- [Revenue 2026 table](https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx?year=2026).
- [Official Finance (No. 2) Bill 2026 memorandum, section 3](https://assets.gov.ie/static/documents/8ee6faff/Finance_No._2_Bill_2026_Explanatory_Memorandum.pdf).
- [President’s 2026 legislation register, Act 46 signed 22 December](https://president.ie/en/the-president/2026-legislation/).
- [Revenue pension contribution limits](https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx).
- [Pensions Authority: accumulated DC benefits less charges](https://pensionsauthority.ie/web-page/how-does-my-pension-scheme-work/).

Recorded plan costs are fund/provider administration or management charges, not
Income Tax. No charge is assumed or generated. A cost already reflected in a
provider valuation is informational and is never subtracted from that balance a
second time. Employer-covered costs need not be recorded as member expenses.

Product display convention (29 December 2026): the pension tax-saving estimate
now uses the labeled **2027** single-person reference band (€46,500), even while
reviewing the 2026 demo, as requested for the planned 2027 launch. Contribution
totals and age/income limits still use their actual tax year. The domain’s historical
2026 band remains €44,000; this UI scenario is not a restatement of 2026 tax law.

Dividend audit: a confirmed paid dividend is realized income of its source holding,
without any assumption of reinvestment or automatic share creation. A later purchase
is a separate contribution/cost record of the purchased holding. Unit coverage
checks receiving cash, explicitly repurchasing the source asset and purchasing a
different asset: each retains the dividend gain once without creating a second gain.

Upcoming Payments uses one shared future window for All, Dividends, Coupons and
Maturities: after the valuation date through day 30 inclusive (UTC calendar days).
Accrued bank interest is not a forecast cash coupon. Historical dividend receipts
remain available independently of this forecast window.

Allocation coverage distinguishes prices from composition. Company sectors use
validated provider equity profiles; REIT/FII company countries use equity profiles
rather than fund look-through. Sovereign bonds and bank debt use their recorded
issuer category. Cash and crypto have no country exposure under this methodology;
the UI separates that from unavailable fund/pension composition. No pension
underlying sector or country is inferred from its plan/provider country.

Daily movers use the same financial calculation with a close-only listing reader
and the same 10-year close window. They skip inception discovery, capitalization,
all-time Treasury origin downloads, benchmark enrichment and sold-holding expansion.
Public close results remain cached; no financial records or quote refresh policies
are changed. The removed quote-strip service and its standalone index reads have
no remaining callers; holdings valuation and the selected benchmark are retained.

Overall sector distribution also consumes the published fixed-income sector
breakdown already obtained for bond funds. It replaces only fully unknown sector
exposure, respects publication dates and preserves an undisclosed remainder.
Contractual debt families are available as bond categories, never fabricated
company industries. Pension underlying composition remains unavailable unless
explicitly provided.

Cash allocation rows now use the existing cash-ledger cost calculation separately
for each currency. Confirmed zero is numeric zero; foreign-currency unrealized FX
is retained, and unavailable dated FX remains unknown. Category totals aggregate
these exact values. Pension balance-only tracking deliberately has no inferred
underlying fund sector. Brazilian fund composition normalizes .SAO to Yahoo .SA
just like prices; failure to retrieve a valid breakdown stays unavailable.

### Pension estimate audit (30 December 2026)

The existing progressive calculation was checked against Revenue's employee
contribution and relief-limit guidance. Regular personal contributions and AVCs
share the age/eligible-income cap; employer funding is excluded. No formula
change was necessary. The requested 2027 reference-band convention remains.
With that reference band, EUR 52,000 earnings and EUR 4,599.96 eligible personal
contributions produce EUR 1,839.98 estimated annual Income Tax relief. Employer
funding of EUR 3,000 does not change it. EUR 450/month entirely relieved at 20%
means EUR 90/month; EUR 500/month means EUR 100 at 20% or EUR 200 at 40%.
Cross-band contributions are split, not all relieved at the higher rate.
These are annual reference estimates before credits, not a reconstruction of
actual PAYE deductions, personal rate-band allocation or a confirmed refund.

Sources rechecked:
- [Revenue: types of employee pension contributions](https://www.revenue.ie/en/employing-people/what-constitutes-pay/employees-pension-payments/types-of-pension-contributions.aspx).
- [Revenue: pension tax relief limits](https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx).

The tax-saving card uses eligible personal contributions already recorded for the
profile's tax year; it never replaces contributions with the unused annual cap or
projects future monthly payments. This remains an estimate, not proof that PAYE
relief has already been paid. Treasury daily movers use verified market-value
observations (clean value plus accrued interest, including TIPS index adjustments),
not cost-only contractual accrual. They are not a pure clean-price return series.

### Cash-paid income transaction grouping (30 December 2026)

The Dividends transaction tab includes both confirmed dividend and coupon cash
receipts. Its total uses each receipt's captured payment-date FX, excludes future
payments and unrelated deposits/redemptions, and remains unavailable if required
FX is missing. Dividend-only analytics retain their existing dividend-only totals.
This changes navigation and display totals only; coupon ledger kinds, cash credits,
security quantities, valuation, and contractual payment schedules are unchanged.
The portfolio performance line still uses linear segments between actual available
observations; it adds no synthetic peaks, interpolation or smoothing.

## Rollover posting and current confirmed prices

A generated capitalized-income adjustment belongs to its reporting month even
when its latest official fixing predates the month start. Its effective posting
day is at least the reporting-month start; its note retains the actual fixing day.
This prevents a January adjustment from retroactively invalidating December's
closed units. The adjustment amount and external-funding classification do not change.

A current month opened on a market holiday can use the latest confirmed trading
session within the existing seven-day coverage window, rather than a stale monthly
carry. The shared valuation reader preserves explicit current manual prices and
newer current quote dates, applies the existing dated FX convention and rejects
future or uncovered observations. No acquisition FX or stored trade is rewritten.
