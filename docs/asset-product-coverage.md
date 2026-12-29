# Coverage review for every asset product

A new product is complete only after reviewing the surfaces below. Preserve
stored taxonomy identifiers, all existing records and the seven-column file
contract. Missing provider information stays unavailable instead of being inferred.

| Surface | Required review |
| --- | --- |
| Classification | Asset type, product type, class/subclass, country, currency, icon fallback and filter options |
| Colors | Stable class identity in filters, holding markers and distribution classes; distinct hues in both languages |
| Distribution | Asset, class, product, currency, country and sector totals reconcile; unavailable fund composition stays unclassified |
| Fixed-income exposure | Only applicable products enter maturity/issuer-sector denominators; retirement age is not a bond maturity |
| Position page | Value, invested capital, monetary gain, FX decomposition, allocation, history and transaction edits |
| Charts | Real observed balances/prices, dated funding markers, monthly change, reporting currency and localized dates |
| Performance | No price/return series fabricated from contributions; unavailable daily TWR is distinct from recorded monetary result |
| Records | Append/edit/delete, source revisions, cash neutrality/internal flows, ownership and portfolio switching |
| Files | Download, upload example, validation, missing details, review/confirmation and round trip of existing rows |
| Persistence | Additive migrations only, backward-compatible backups and prior contracts, no test changes to real portfolios |

Pension coverage is exercised by `pension-visual-review.test.ts`,
`pension-consistency.test.tsx`, `pension-result.test.ts` and the Docker disposable
schema script `test-irish-pension.ts`. These checks supplement visual review of all
allocation tabs and the asset detail; they do not establish tax eligibility or
provider retirement rights.
