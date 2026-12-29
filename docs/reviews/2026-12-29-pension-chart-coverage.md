# Pension chart and category consistency

- Six stable, distinct asset-class colors are shared by position filters, holding
  markers and distribution classes. Pension is violet rather than orange or cash
  blue. Pension asset/product allocation slices retain that identity.
- Distribution tests reconcile pension assets, classes, products, currencies,
  sectors and countries. Unknown fund composition stays unclassified. Pension is
  excluded from bond maturity/issuer-sector denominators; retirement age is not a
  bond maturity. All eight allocation tabs were checked visually on the local demo.
- Every pension metric group is expanded. Labels use consistent title casing,
  preserving user-entered names and acronyms. The allowance tooltip has only the
  selected amount and the fiscal cap; redundant labels around the bar are removed.
- One estimated tax-saving card replaces the two flat 20%/40% scenarios. It computes
  the difference between progressive pre-credit Income Tax before/after the eligible
  personal contribution. The displayed default is the 2026 single-person reference
  band, EUR44,000 at 20% and the remainder at 40%. This is explicitly a reference
  assumption, not the user's confirmed marital status, rate band, liability or refund.
  Unknown future-year bands return unavailable. Employer payments are excluded from
  the personal deduction. A test covers deductions crossing both bands.
- The pension page has monthly value evolution, a recorded-balance chart with
  contribution/withdrawal/provider-update markers, and monthly balance change.
  Monetary charts use recorded data. No fund quote, unit price, average purchase
  price or daily TWR is fabricated. Period-return percentages remain unavailable
  without sufficient valuations; contributions are not treated as fund returns.
- Asset chart axes share localized UTC month labels (Dez/2026, Dec/2026); tooltip
  dates include day and year. Purchase-average legends are translated and capitalized.
- All existing pension plan options remain available, per the user's clarification.
  UI labels distinguish employer DC plans, standalone PRSAs and PRSAs for AVCs.
  This is shared monetary tracking, not identical legal/provider retirement rules.
- The standing review process is recorded in docs/asset-product-coverage.md.

Verification: 669 unit tests passed; final targeted pension, distribution, date and
estimate tests passed. Typecheck and lint passed. Read-only browser checks covered
pension metrics/markers, monthly chart and allocation tabs; no financial demo rows
were modified. Separate production compilation passed. The BTC price legend and both chart-date
formats were also verified in the integrated browser; no browser console errors.

Rule sources:
https://www.revenue.ie/en/jobs-and-pensions/calculating-your-income-tax/tax-rate-band.aspx
https://www.revenue.ie/en/jobs-and-pensions/pension/relief/tax-relief-limits.aspx
https://www.revenue.ie/en/jobs-and-pensions/pension/products/prsa.aspx
https://www.revenue.ie/en/jobs-and-pensions/pension/relief/contributions-to-prsa-avc.aspx
https://pensionsauthority.ie/scheme-members-and-prsa-contributors/understanding-pensions/paying_more_to_improve_benefits/prsa_as_an_avc/
