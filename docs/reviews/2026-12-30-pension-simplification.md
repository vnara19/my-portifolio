# Pension forms, account profile and recorded balances

The pension category now uses vermillion, distinct from cash blue. Add > Pension
contains Contribute, New plan, Update balance, Withdrawal and Plan fee. Forms omit
notes, contribution fees, valuation fees, bonus/included-balance checkboxes and
opening balance. New plans begin at zero; legacy opening balances, included
contributions, fees and literal notes remain supported by CSV, backups and existing
transaction corrections. The seven-column transaction format is unchanged.

The account stores an optional current-year age, eligible gross income and currency.
Registration offers these fields optionally; Settings is the editing surface. The
calendar year is automatic, never a full-date input. Income currency must be enabled
in at least one owned portfolio. An Irish pension allowance requires EUR income;
other currency amounts are never silently reinterpreted or converted. Existing plan
profiles remain readable, and account updates preserve prior-year plan snapshots.
Income fields are excluded from authentication token claims.

Plan name, provider, type and planned retirement age are edited beside their values
inside the asset page, with ownership and revision checks. They are no longer Add
menu tabs. New zero-balance plans stay visible; exhausted funded plans stay closed.
Duplicate plan names are rejected because CSV identifies plans by name.

The annual section shows four metrics: personal contributions, employer
contributions, annual contribution cap and unused allowance. A two-segment bar has
accessible value labels and tooltips. Contribution breakdown, conditional 20%/40%
tax scenarios and other recorded plan totals are collapsed. Employer payments are
not presented as personal tax relief. No actual tax saving or refund is claimed.

A provider-based result decomposition reconciles final native balance minus opening
and subsequent external funding plus withdrawals. Investment result is translated
at the selected reporting rate; currency impact reconciles dated funding FX with
that rate. Provider valuations are not cash flows. No fund prices or daily returns
are invented. The pension evolution chart uses recorded monthly balances and
period ranges, without daily-TWR percentages or an insufficient-daily-history error.
The duplicate monthly balance-change chart is omitted for pensions.

Withdrawals before the configured retirement-age year are rejected in the form,
service, corrections and import. This is a user planning restriction, not a legal
eligibility certification. Year-end age is not a date of birth; exact birthday and
provider exceptions are not modeled. A withdrawal records received amount and a
manually entered tax/charge; it does not calculate withholding. A separate Plan fee
is a provider/fund charge. These fields retain the existing recorded-charge ledger.

Net Contributions uses Chart/Table tabs and nine requested Y-axis ticks. Negative
monthly net contributions remain red; cash deposits and subsequent internal buys
are not counted twice. The detailed table retains currency and two decimals.

## Verification

- Full unit suite: 664 passing before the additional token privacy test; targeted
  registration/result tests passed including that additional test.
- Docker disposable-schema pension integration: signup, global annual profile,
  stale revisions, zero-opening plan/contributions, income currency validation,
  retirement planning gate, copied fiscal records, CSV preview rollback and
  replacement, monetary editing, fees, ownership and cash neutrality passed.
- Typecheck, lint and separate production compilation passed. Multi-portfolio
  ownership, currency settings, atomic edits and minimum/maximum counts passed.
- Integrated-browser read-only checks: simplified forms, account profile, planned
  withdrawal block, normal transaction section, result decomposition, monthly
  balance period selection and Net Contributions Chart/Table tabs passed.
- Only additive schema changes applied to local Docker. Neon/production unchanged.

## Rule sources

- Revenue contribution percentages and EUR115,000 earnings ceiling:
  https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx
- Individual standard-rate band and multiple-employment allocation:
  https://www.revenue.ie/en/jobs-and-pensions/calculating-your-income-tax/tax-rate-band.aspx
- Employer pension and conditional early access:
  https://www.revenue.ie/en/jobs-and-pensions/pension/products/occupational-schemes.aspx
- PRSA product and employer contributions:
  https://www.revenue.ie/en/jobs-and-pensions/pension/products/prsa.aspx
