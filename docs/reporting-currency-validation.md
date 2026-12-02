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
