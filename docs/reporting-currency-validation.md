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
