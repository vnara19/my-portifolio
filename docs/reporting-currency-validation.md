# Reporting currency validation

This audit checks the saved Preview portfolio through 2 December 2026, using
read-only queries. All saved accounts are included (one account): 20 holdings,
including 19 active holdings and one fully sold holding. No transaction, valuation,
account preference or production record was changed for the audit.

## Results in each reference

USD, EUR and BRL each passed the same checks:

- 940 dated portfolio observations; linked TWR agrees with an independent arithmetic replay.
- Current value reconciles with the BRL storage balance and selected reference FX.
- Historical values reconcile across currencies using the dated FX observations.
- Monetary profit reconciles with net funding and the canonical realized/unrealized result.
- All six chart periods reconcile with their opening value and dated cash flows.
- Asset, asset-class, product-type, currency and sector distributions sum to the same
  portfolio value and 100%; historical class/currency stacks reconcile to their total.
- Monthly profitability and 30 completed months of portfolio/benchmark beta, Sharpe
  and Sortino calculations reconcile in the selected reporting currency.
- All holdings' cost-return percentages and available daily percentages reconcile
  with their respective monetary denominators. Summed holding results reconcile
  with portfolio gains, allowing only accumulated cent rounding.
- Price, native instrument Performance and native instrument Risk are invariant
  when only the account reporting currency changes.
- Gain Breakdown is available and reconciles for all 19 active holdings. Price,
  FX and costs sum to the open gain; the FX component is zero for a native/reference
  identity. The sold holding has no open gain composition, as expected.

The official Treasury origin feed is loaded before comparing the three runs so a
cold download exceeding the UI's eight-second wait is not misclassified as a
currency-dependent change to instrument performance.

## Scope and limits

This validates the arithmetic and currency consistency of the saved dataset and
chart inputs. It does not certify third-party quotes against a broker statement,
create unavailable history, or guarantee future provider data. Unsupported native
market metrics and insufficient horizons continue to display unavailable values.
The configured risk-free rate is preserved; changing currency does not select a
new central-bank rate automatically.

## Menu and release checks

The currency picker uses the shared rounded, dark popup with a primary-color
selection and checkmark. Desktop and 440px phone checks covered all three options
after selecting, outside-click dismissal, Escape dismissal and viewport containment.
No account setting was saved during this menu-only check. All 344 unit tests,
lint/type checks and an optimized build passed.

The audit can be repeated with `scripts/audit-reporting-currency.ts`, explicitly
supplying AUDIT_USER_EMAIL and an optional private AUDIT_OUTPUT path. Financial
output must remain outside version control.

Revalidated on 2 December after the CDB daily conversion fix: all three reference
currencies passed again, including all 20 holdings and 940 dated observations.
The ten active CDB native daily gains also reconciled to contractual accrual;
reference-currency gains include FX and may therefore be negative.

The local opening quote check completed on 2 December at 17:54 UTC (32 seconds
for the quote run), and the browser returned to Updated just now with no console
errors or warnings. The earlier generic quote-check notice was not reproduced;
its cause is unconfirmed. Rejected opening requests now log only stage/status,
and client failures log their error reason for diagnosis if it recurs. This does
not change refresh intervals, access controls, or substitute unavailable prices.

Cash form review confirmed a short currency hint, left-aligned amount entry,
and a green native-currency total in USD/EUR/BRL. No BRL conversion caption or
redundant Base Currency field remains in the Cash creation form. Type checking,
targeted lint, the opening-lifecycle test and local production build passed.


## Return comparison tables — 3 December 2026

The new table calculations passed seven focused return tests (funding, withdrawals,
dividends, commissions, partial inception periods, CAGR, leap-day boundaries,
missing observations and common dated currency conversions). The full existing
suite plus these tests passed (359 tests); an additional provider-window test
passed for the ten-year anniversary boundary. A ten-day buffer keeps preceding
market closes available when an anniversary falls on a weekend.

Read-only focused checks against current saved data passed in USD, EUR and BRL:
941 observations through 3 December, 11 trailing windows, 32 monthly observations
and three calendar-year rows. Portfolio 1M/3M/YTD/1Y returns matched the existing
chart functions; monthly and compounded annual values matched Portfolio
Profitability; differences matched portfolio minus benchmark in percentage points.
The earlier complete 940-observation financial audit was also replayed through
the new table functions in each currency and passed.

The first broad live attempt was interrupted by a closed Neon connection, and a
retry timed out downloading a public historical source. These were availability
failures, not passing reconciliations. The subsequent focused live checks passed;
no fabricated zero or replacement benchmark was used. Native position risk/price
metrics and the separate price quote strip were not redefined.

Desktop and 440-pixel mobile browser review confirmed both new panels below
Holdings Performance, all three Monthly Returns controls and bounded horizontal
table scrolling without page overflow. The local build and type/lint checks
passed. No portfolio writes, account currency changes, migrations or releases
were performed for these checks.

### Simplified comparison presentation — 3 December 2026

The visible benchmark label is now consistently S&P 500; its underlying
^SP500TR total-return series is unchanged. Table subtitles follow the account's
reporting currency. Requested footer explanations were removed. As requested to
match the supplied Koyfin screenshots (for example 29.54 minus 9.20 = 20.34),
Vs. Benchmark retains arithmetic subtraction and displays the percent sign.
Mathematically that difference is still measured in percentage points; this is a
presentation convention, not a switch to geometric relative wealth return.
The accessible caption retains that distinction.

The 1 Day window remains a calendar-day comparison through the portfolio's
as-of date. When the index has not published a newer close, both boundaries may
resolve to the same close and produce zero. This does not claim that the last
two distinct trading sessions had identical closes. Existing missing/stale-data
rules remain unchanged. Eight focused calculation/provider tests passed after
these presentation changes; no account or holding data was modified.

### Latest observed daily comparison — 3 December 2026

The 1 Day column now uses the last two distinct valid index observation dates
at or before the report date, and measures portfolio TWR over those exact dates.
The ending date is displayed below the column heading. Weekends and holidays
therefore do not create a zero merely by carrying forward one close twice.
Missing portfolio endpoint observations suppress portfolio/excess values; missing
or stale index observations suppress the comparison rather than invent returns.
An unchanged index value on two actual dates remains a legitimate zero.
Other trailing periods and monthly/annual returns are unchanged.
Eight focused return tests passed, including common-date cash-flow adjustment,
weekend gaps, future-date exclusion, missing observations and true zero returns.

The full unit suite passed (361 tests). Read-only checks of current saved data
passed in USD, EUR and BRL (941 observations, 11 trailing periods, 32 monthly
observations and three calendar years per currency). The local build passed.


## Quantitative metrics and risk-free audit — 3 December 2026

The twelve-metric table uses the same reporting-currency portfolio observations
and S&P 500 total-return history as Analysis. Completed monthly samples exclude
partial first/current months. Daily maximum drawdown uses flow-adjusted wealth
within the selected complete-month boundaries. Tables show only TWR and the
selected reporting currency; quantitative columns fit a 280px minimum table,
with wrapping labels and compact mobile figures rather than forced 400px width.
Trailing/monthly multi-period matrices retain bounded horizontal scrolling.

The account's saved risk-free rate is passed from AnalysisPage to both Risks
and Quantitative Metrics. Alpha, Sharpe and Sortino use it; the other nine
quantitative metrics and the trailing/monthly returns must not change when only
this rate changes. Saving now explicitly invalidates Analysis, and Settings
identifies Alpha alongside Sharpe/Sortino. Audits vary the rate in memory only;
no user preferences are changed.

Annualized Sharpe/Sortino are the conventional monthly estimates scaled by
sqrt(12), consistent in both views; this does not restrict the sample to one year.
Sharpe uses sample volatility; Sortino uses the root mean squared downside
shortfall. The annual input is treated as an effective annual percentage and
converted to its equivalent compounded monthly rate. Tests verify recombination
back to the annual input and sensitivity/invariance in three currency scenarios.
The saved risk-free assumption is not automatically exchanged or replaced on a
currency change; Settings asks the user to review that assumption.

The full unit suite passed (369 tests). Read-only live table reconciliation
passed in USD, EUR and BRL with 941 daily observations, 32 monthly observations,
11 trailing periods and 12 quantitative metrics using 30 completed months.
Independent calculations cover annualization, sample volatility, correlation,
beta, alpha, Sharpe, Sortino, active return, capture and positive months, plus
risk-free sensitivity. Daily drawdown has known-path tests including intramonth
losses and added capital. Different reporting currencies need not produce equal
returns or risk: each currency uses its own dated converted wealth series.

The expanded read-only audit also passed on all 20 recorded positions and 941
observations per currency. It independently reconciled dated portfolio TWR,
reporting-currency valuations, monetary gains/profit, period returns, annual
compounding, risk ratios, distribution totals/shares and price/FX/cost gain
breakdown sums where applicable. Native Price/Performance/Risk fields stayed
identical across reporting-currency runs. Each currency used the same saved
account risk-free setting. This validates internal calculations against stored
inputs; it does not certify external vendor quotes against broker statements.

Final browser checks confirmed the three identical TWR · USD subtitles and the
quantitative table fitting without horizontal scrolling at 440px (356px table)
and 390px (306px table). Help opened on activation, dismissed outside/on Escape,
and was not clipped by the table. The temporary viewport was reset. The earlier
review also confirmed the Performance selector and Portfolio · TWR legend,
period selection and unavailable multi-year values. No portfolio, authentication
or account-preference data was written during validation.

### Display simplification — 3 December 2026

Quantitative Metrics now displays nine rows, excluding Beta, Sharpe and Sortino
because those remain in Risks. Risks shows only the saved annual Risk-Free Rate
and its edit link. The trailing 1 Day heading no longer displays the observation
date; its actual-date alignment and value tooltips are unchanged. This is a
presentation-only change; formulas, data sources and risk-free dependencies are
unchanged.

## Country allocation (15 December 2026)

Added country-allocation tests for whole-fund weighting, issuer-vs-listing identity,
US equity and fixed-income feeds, dated European disclosures, expanded country
tables, future-history rejection, missing coverage and USD/EUR/BRL valuation-scale
reconciliation. Current country providers do not offer a historical profile archive;
historical screens retain recorded direct-country metadata and otherwise Other.

A read-only check of the existing 19 active development holdings returned 12 buckets,
3.14% Other and 18.34% Not Country-Specific, with no source request failures in that
run. These are observations of that portfolio and source date, not guaranteed
coverage targets. No holdings, transactions or settings were modified.

Live public-provider probes also covered VXUS and BND (US equity/bond funds), UETW,
XDWT, VWCE and EUNA (European equity/bond funds), plus SAP.DE (company profile).
The ETF parsers use source publication dates and absolute fund weights; remaining
cash/unclassified allocations stay Other. TickerInside's country file is used with
attribution, justETF tables preserve Other, and Financial Times is an ISIN identity
resolver only, never a country-of-exposure inference.

Repeat the read-only local check with `node --import tsx scripts/audit-country-exposure.ts`.
Set `AUDIT_USER_EMAIL` explicitly if the selected database has more than one user.
The script prints coverage percentages/counts only, never balances or credentials.


## Fixed-income allocation and loading (15 December 2026)

The extended read-only distribution audit covered 19 active holdings and 15 eligible
income positions. Maturity and Fixed Income Sectors both reconcile to eligible
income value and 100%. There was 0% Not Classified in each current income view;
12.30% of the income denominator was the CSH2 Not Applicable maturity category.
Country coverage in that run was 3.14% Other and 18.37% Not Classified. Counts and
percentages depend on current positions and source availability. No financial or
authentication record was changed.

Targeted tests cover contractual-date boundaries, partial fund coverage, currency
scaling, exclusion of equities, historical publication cutoffs, unknown/open-ended/
not-applicable distinctions, official ISIN verification, fund versus benchmark
weights, and free US maturity/composition payloads. Live loaders confirmed BND
(US) and the official iShares EUNA reference (Europe). Unsupported UCITS/fund sources
remain Not Classified; coverage of every future product is not claimed.

Public app-icon access is tested separately from protected portfolio/API routes.
The iPhone icon is a real PNG, with no external font/image runtime dependency.
Browser and iPhone visual/manual confirmation remains the user's testing step.

## Revalidation — 19 December 2026

The read-only development audit passed in USD, EUR and BRL: 20 holdings, 957
portfolio observations and 30 completed risk months. It reconciled current NAV,
dated cross-currency history, independent TWR and monthly risk calculations,
chart periods, distribution totals, native position identity, costs, open-gain
attribution and combined holding/cash gains. The sole unavailable open composition
is the sold holding. No transaction, cash movement or acquisition FX was changed.

The realized-profit chart now includes cash-FX realization, matching the existing
portfolio card. A ten-test cash suite covers dated realization and funding
boundaries. All 536 unit tests, lint/types and an isolated optimized production
build passed. Four benchmark tests include all nine native/reporting currency
pairs, zero-variance USD cash, daily CDI compounding and stale/mixed FX rejection.
An isolated synthetic schema verified preference ownership, CDI eligibility,
concurrent currency changes and the BRL-disable restriction. The live public CDI
source returned 2,509 observations through 17 December 2026.

The independent asset replay checked 5,244 rolling-volatility points in each
currency. See the methodology's RendA+ caveat: reproducing the source's October
price jumps confirms the calculation, not the economic correctness of every
third-party historical quote. Provider discrepancies must not be hidden by
clamping volatility or rewriting transactions.

The additive benchmark migration was applied only to verified Neon development.
Production migration and release remain separately authorized operations.

## Date-only broker coupon calendars — 20 December 2026

Thirty focused bond/cash tests passed, including verified semiannual cycles whose
coupon day differs from maturity and explicit schedules with unavailable amounts.
The receipt-only isolated integration suite passed: unknown forecasts remain
unspendable, the confirmed net receipt is credited once with dated FX, principal
and acquired-interest recovery reconcile, and numeric/null schedule entries survive
backup/restore without reopening confirmed entitlements. Lint, types and an isolated
optimized production build passed. No form fields or default calendar behavior for
other bonds were changed. The development calendar update additionally fingerprints
all trade/cash records and current pending notifications before and after the edit.

Receipt-flow follow-up checks cover the success close/background refresh boundary,
releasing the save lock on failure, existing-confirmation idempotency, and filtering
new conversion sources independently of destinations. The positive-balance filter
uses Decimal precision, excludes zero/negative/unavailable and disabled currencies,
and adds no extra balance/provider request. User-owned visual testing remains
separate from the automated backend, type and production-bundle checks.
