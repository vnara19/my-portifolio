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

## Pension interface and file compatibility

New manual plans and missing-details forms offer Company Pension only. Plan type
is immutable on edit. Existing PRSA/PRSA-AVC contracts, backups and historical CSV
imports retain their original types. Name, provider and planned retirement age
remain editable in the compact asset header. The normal metrics precede pension
allowance/details, then FX composition, value evolution, recorded balance and
monthly balance change. Metric help is keyboard/focus/hover accessible; allowance
amounts and percent remain visible without interaction.

The seven-column example includes all ten supported pension movements, including
opening and already-included historical contributions. Download uses the same
`PENSION:plan name` symbols and EUR amount/price-1 convention. CSV is a transaction
audit, not a complete plan/profile backup: new imported plans still need provider
metadata. The full backup retains plan contracts and fiscal history.

Financial Profile is an account-level label; its eligible gross **annual** income
and year-end age are still versioned by tax year. An update during the year changes
the current year’s annual expectation, not historical profiles. No income FX or
unknown provider return is inferred.
