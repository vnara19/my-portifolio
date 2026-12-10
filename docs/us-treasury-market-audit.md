# U.S. Treasury market valuation — 5 December 2026

## Required market pricing and purchase fields — 10 December 2026

New U.S. Treasury purchases require verified market pricing. The server recognizes
Treasury CUSIPs/ISINs independently of the client pricing flag and always prepares
verified terms, dated indexes and price boundaries before any purchase writes.
Unavailable data blocks creation; there is no purchase-cost fallback for new
Treasuries. Existing holdings and generic U.S./European bonds remain unchanged.
The form retains the daily reference panel, removes the successful market-mode
notice and shows a red error if the requested market data cannot be verified.
It does not claim the provider is offline when the cause is unknown.

The date label is consistently Purchase Date across bond forms. The stored
`settlementDate` contract and its dated calculation semantics are unchanged;
no historical dates are rewritten. User purchase fields start empty, including
interest paid per bond for Bills. An explicit 0 confirms no interest was paid;
blank interest is required/invalid for all structures. The quantity formula hint
is removed. Blank/invalid purchase fields use the shared red required feedback
and keep Add position disabled.

This supersedes earlier purchase-cost fallback and Settlement Date UI wording
below. Generic bonds still use their existing cost-based model; Brazilian bank
deposits use their existing contractual accrual model, not public market quotes.
No database migration, data writes or valuation-policy migration is included.

## Indexed Treasury extension — 10 December 2026

TIPS and FRNs now use the same official daily bid-reference valuation path as
Bills, Notes and Bonds, when all required terms, prices and dated indexes are
verified. This supersedes the conventional-only scope below. Existing cost-only
positions are not silently migrated. Generic bonds and Brazilian products are
unchanged.

- TIPS clean value scales original nominal principal by the exact date's index
  ratio before applying the clean price. Earned interest and each paid coupon
  use their own dated inflation factor. Only redemption principal has a floor
  at the original nominal amount; coupons have no such floor.
- FRNs use Treasury's published cumulative interest per USD 100, keyed by the
  **end of the accrual period**, rather than the dataset publication date. Coupon
  periods are quarterly. Accrued interest resets on coupon dates; the completed
  period's published amount becomes a distribution, never a fixed-rate forecast.
- Both current and legacy Fiscal Data index tables are supported. For a TIPS
  whose current ratio is absent, the ratio may be calculated to five decimals
  from the official reference CPI for that effective date divided by the verified
  original dated-date CPI. CPI observations must agree across securities. No
  stale ratio, auction price, forecast or interpolated market price is substituted.
- The inclusion path verifies historical coupon and valuation boundaries, and
  the refresh path retrieves indexes before publishing updated values. Maturity
  exits use the inflation-adjusted TIPS principal, including its statutory floor.
- Future indexed coupon amounts and a guaranteed gross return to maturity are
  not displayed. Contractual past distributions still enter performance once,
  without creating cash holdings, receipt records or reinvestment.
- Missing indexes leave the valuation unavailable. Therefore the form retains a
  compact availability indication; supporting all five types cannot guarantee
  that every security and historical purchase has complete public data.

Sources: Fiscal Data `tips_cpi_data_detail_v2` / `tips_cpi_data_detail` and
`frn_daily_indexes_v2` / `frn_daily_indexes`, the original auction terms, and the
same FedInvest price reference documented below. Public, read-only checks used
CUSIPs 912828V49 (TIPS) and 91282CMJ7 (FRN). No user positions were created.

Validation: 423 unit tests passed, including independent numeric checks of
inflation, deflation, maturity floors, variable coupons, the official reopening
rounding example, missing effective dates,
USD/EUR/BRL conversion, partial holdings and coupon-adjusted TWR. TypeScript and
targeted lint passed. Visual checks are performed by the user.

## Scope

Entry update, 10 December 2026: new U.S. Treasury entries must come from the
official price list. The identifier and Treasury identity are read-only; published
maturity, structure and automatically resolved terms cannot be edited. The form
automatically selects market valuation when price and terms match, otherwise
explicitly reports purchase-cost tracking. No user valuation toggle remains.
Personal purchase amounts remain user-entered; Treasury Bills use zero purchase
accrued interest. Generic bond entry is unchanged. The user performs visual checks.

Only newly added U.S. Treasuries with a verified official CUSIP, matching official
terms and dated price can select Market Value. The supported securities are
T-Bills and conventional fixed-principal, fixed-rate Notes and Bonds with regular
semiannual coupons. Original pre-2000 issue dates and month-end coupon calendars
are supported. TIPS, FRNs, callable securities, STRIPS and irregular initial
coupon periods retain purchase-cost tracking. Existing assets are not silently
converted. Brazilian deposits, Tesouro Direto and generic U.S./European Bonds keep
their existing forms and valuation policies.

## Official sources and meaning

Prices: https://www.treasurydirect.gov/GA-FI/FedInvest/todaySecurityPriceDetail
Terms: https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/
Methodology: https://tfx.treasury.gov/sites/default/files/2024-03/Appendix-1-2-4300.pdf
Interest rules: https://www.treasurydirect.gov/files/laws-and-regulations/auction-regulations-uoc/31-cfr-part-356.pdf

The FedInvest SELL column is a dated bid reference for mirrored market-based
Treasury special securities, based on the corresponding marketable Treasury.
It is a daily market-value estimate, not a retail executable quote, guaranteed
closing price or broker cash settlement. Program-specific pricing floors can
also differ from unrestricted retail prices. No auction yield or auction price
is substituted for a current price. Clean price per USD 100 of nominal principal
is distinct from accrued interest and the actual total paid by the investor.

The original auction supplies dated date, first coupon, maturity, coupon rate,
frequency and exclusion flags. A reopening issue date does not restart accrual.
Original terms and price must agree on CUSIP, type, coupon and maturity. No API
key, subscription, brokerage login or private holdings are sent to providers.

## Valuation and payments

- Clean holding value = nominal principal held × published clean price / 100.
- Regular coupon = nominal principal held × annual coupon percentage / 200.
- Accrued interest uses actual elapsed days / actual days in the semiannual
  coupon period. Following Appendix B, accrued interest per USD 1,000 is rounded
  to five decimals before scaling the holding. Final BRL holdings use cents.
- Position value = clean holding value + accrued interest. Future coupons are
  not capitalized. Bills have zero coupon accrual; their value follows the price.
- Coupon entitlement is included once as a gross contractual distribution out of
  the tracked portfolio. It creates no cash asset, persistent receipt transaction,
  reinvestment or additional units. It is not a claim that a broker credited cash
  or that tax was withheld. Existing actual zero-unit receipts take precedence.
- The first coupon's recovery of interest paid at purchase is handled by the
  existing cost-recovery accounting, so this is not counted as new profit.
- At maturity the principal exits at nominal value using dated USD/BRL, rather
  than the last market price. The final coupon remains a separate entitlement.
- Purchase amounts and fees remain user-entered facts. Settlement Date is explicit
  in the Treasury form. All reporting conversion and dated flows use the same
  recorded settlement/coupon dates and historical FX conventions as the app.

A coupon drop therefore does not become a false loss in TWR or daily gain.
Buying another asset with the proceeds is a new purchase, with no automatic
reinvestment into the Treasury. The calculation does not maintain a cash wallet.

## History, freshness and incomplete coverage

The official anonymous public form supports bounded historical reads, including
weekend/holiday fallback within seven days. The initial save verifies settlement,
month ends, coupon dates, existing transaction boundaries, today and the prior published price.
At most 125 distinct valuation dates are loaded per save, in batches of three.
Failure is explicit and the user may choose Purchase Cost; nominal value is not a
fallback market price. A process cache shares public daily tables for five minutes.

This is not a complete historical daily-price import. Unobserved weekdays are
not assigned invented prices or zero returns. TWR can use verified boundaries;
missing required flow-boundary prices invalidate the dependent return. Daily
risk measures stay unavailable when daily coverage is incomplete. Daily prices
accumulate through the existing five-minute visible-page check. The date of the
last published market observation remains visible. Provider failure retains the
last valuation reference rather than overwriting it with zero or cost.

Public price requests overlap the quote check; bond conversion waits for the
updated FX fixing, avoiding both a race and an extra serial provider timeout.
Observation merges and repeated refreshes are idempotent. Purchase corrections
retain already collected historical daily observations. Market prices are
server-owned; client submissions remain purchase-cost contracts plus an explicit
request for verified Treasury pricing. Backup readers preserve optional Treasury
metadata while legacy bond contracts remain valid. No SQL migration is required.

## Validation

- 412 unit tests passed, including independent numeric checks for Actual/Actual,
  official Treasury rounding, leap years, April/October month ends, premium/
  discount scaling, partial holdings, three reporting currencies, coupon dates,
  payout-neutral TWR/daily gain, principal at maturity, unsupported structures,
  server-only market inputs and metadata JSON round-trip.
- A live official Bill, Note and Bond each matched price and original terms.
- An isolated fictional purchase passed save/reload, historical monthly carry,
  coupon distributions, nominal repayment at maturity, USD/EUR/BRL gains, per-bond
  display prices, position values, Overview TWR and repeated refresh checks. No cash
  asset or coupon receipt was persisted; the disposable schema was removed.
- Full local build and type checks passed before the final presentation review.
  No Vercel deployment or real portfolio transaction was used for testing.

The Month By Month investment change includes contractual distributions without
counting them as new funding or principal redemptions. Automatically derived
Treasury distributions are excluded from the visible Transactions list by the
existing automatic-income filter and are not exported as actual broker receipts.
A complete recent daily window can become available independently of gaps in
older imported observations.
