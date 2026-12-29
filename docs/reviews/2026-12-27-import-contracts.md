# Compact contract completion — 27 December 2026

## Changes

- Removed the optional asset-selection section. The preview retains totals and only actionable exceptions. Removing a pending asset still excludes its transactions; excluded assets can be restored.
- Pending contracts use compact red rows with their symbol, completion action and remove action. Removed the repeated generic contract instruction.
- FIXED, TESOURO and BOND namespaces open the corresponding form directly. Recognized Brazilian deposit products are fixed to CDB, LCI or LCA. Explicit issuer, trailing valid maturity and CDI/IPCA/fixed yield terms are prefilled; unspecified or malformed terms remain missing.
- Treasury matching requires a unique exact family, maturity and coupon structure in the official catalog. Imported quantity, date and invested total are preserved. The historical contracted rate is never replaced with the current offered rate.
- U.S. Treasury identifiers open the government-security form. Other bond identifiers retain verified issuer-country metadata where available; ISIN prefix alone does not determine issuer nationality.
- The seven-column example now contains 26 distinct purchase assets and 41 movements, covering the offered product families, three cash currencies, all six directed conversions and other supported cash/income movements. Notes explain the examples in the account language; repeated symbols represent different movements, not duplicate purchase examples.
- Filled missing Portuguese yield/total-paid labels and translated the identified-asset classification summary.

## Verification

- Type checking and lint passed; 621 unit tests passed, including six contract-default/matching tests and complete-example coverage in both languages.
- Integrated browser: example detected 26 assets and 41 transactions. Thirteen listed/crypto identities were prepared automatically; thirteen contracts remained for review. No asset-selection section or repeated generic contract text appeared.
- CDB opened directly with product, Example Bank issuer, 110% CDI, maturity, quantity, total and date filled. LCA opened directly with LCA, IPCA+6% and the supplied dates/amount. Exact Selic 2031-03-01 matched the official title and requested only the missing contracted rate.
- U.S. Treasury identifier opened directly in the U.S. government path. The external official-price check was unavailable during this browser inspection; missing verified terms stayed blocked instead of being invented. No claim is made that every external provider is always available.
- Disposable local Docker regression passed: rollback, signed confirmation, insufficient cash, ownership isolation, completed bank deposits/bonds/crypto/funds/stocks/Treasury, redemptions, coupons, partial sales, append deduplication, full replacement, seven-column round trips, third-currency fees and automatic identity preparation followed by confirmed import.
- Browser preview was canceled without applying transactions. Both user portfolios were preserved; test remains empty with USD/EUR/BRL zero cash. Neon and Vercel were not changed.
