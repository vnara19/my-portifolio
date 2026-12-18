# International bond market-data audit

Read-only research performed on 18 December 2026. Scope: individual international
USD/EUR bonds, including corporate and sovereign issues. Brazilian domestic fixed
income is excluded. No holdings, purchases, coupons, cash or historical valuations
were changed. Public provider responses were inspected outside the repository;
no personal portfolio export is included here.

## Decision

Do not enable a general automatic valuation adapter from the sources tested.
Free partial coverage exists; reliable universal coverage was not established.
Keep the current purchase form and purchase-cost valuation for generic bonds,
with a short bilingual notice that automatic market pricing is unavailable.
The existing official US Treasury pricing path remains separate and unchanged.
This audit is not an implemented German-government or corporate pricing adapter.

## Direct API tests

[Atlantis API](https://www.atlantisdatasolutions.com/api) advertises a free tier
of 100 requests per hour. Anonymous JSON requests to `/v1/bond/{identifier}`
were tested sequentially with 20-second request timeouts: 30 distinct securities
plus two CUSIP cross-checks, for 32 requests. No paid plan or account was opened.

- 28 responses returned HTTP 200; four returned 404 (the two Morgan instruments,
  each queried by ISIN and CUSIP).
- 27 responses carried a 17 December 2026 price date. One matured Microsoft
  control returned an old 2022 observation; HTTP success is not current coverage.
- Only 11 responses had a confirmed/verified price-basis flag. The other 17 did
  not establish whether the price was clean or dirty. **11 does not mean 11 fully
  validated valuation feeds**: date provenance and accrued-interest assumptions
  still require verification.
- Several responses used a universe date or feed-file date rather than a clearly
  identified trade/quote timestamp. Some cash-flow conventions were assumptions.
- Microsoft 2050/2060 reference coupon fields returned 2.52/2.67 instead of
  2.525/2.675. Such fields must not overwrite exact contractual coupon terms.
- The free price-history endpoint exposed a limited observation window, not a
  proven complete daily history since acquisition.

The response attribution notice does not establish commercial permission. The
[service terms](https://www.atlantisdatasolutions.com/terms-of-service), sections
5 and 7, restrict commercial exploitation and bulk automated downloading without
authorization. Free access must not be presented as a free redistribution licence
for a future commercial portfolio service.

Sample identifiers (including negative controls):

```text
US61768UU475 US61690D6W39 61768UU47 61690D6W3
US172967KU42 US037833BX70 US594918CC64 US594918CD48 US594918BL72
US594918BJ27 US91282CKQ32 US91282CJY84 US105756BK57
DE0001102424 DE0001102481 DE0001102523 DE0001135044 DE000BU22106
FR0014007L00 IT0005425233 ES0000012B88
IE00BV8C9B83 IE00BKFVC568 IE00BMQ5JL65 GB00B24FF097
EU000A1Z99R5 EU000A2SCAJ7 XS2626024868
XS2625968347 XS2280845145 XS2189613982 XS2615680399
```

The GBP Gilt is a currency control, not an assertion that GBP entry is supported.

## Official German reference prices

The [Bundesbank documentation](https://www.bundesbank.de/en/statistics/money-and-capital-markets/interest-rates-and-yields/prices-and-yields-of-listed-federal-securities/prices-and-yields-of-listed-federal-securities-793580)
describes individual federal-security reference prices updated each trading day.
Anonymous SDMX JSON requests worked for `DE0001102424` and `DE0001102523`:

```text
https://api.statistiken.bundesbank.de/rest/data/BBSSY/D.KCP.EUR..DE0001102424.A?format=json&startPeriod=2026-12-10
```

Series metadata identifies EUR and percent units. Weekend observations can be
null and must not become zero. The same query for BMW `XS2625968347` returned
404, confirming this is not coverage of all German issuers. The 17 December
reference for `DE0001102424` independently matched the aggregator's number.
[Finanzagentur factsheets](https://www.deutsche-finanzagentur.de/en/federal-securities/factsheet/isin/DE000BU27022)
also expose clean, accrued and all-in reference fields for selected federal issues.
This is a promising official partial adapter; licence/attribution, exact terms,
dated accrued interest and financial integration still need implementation review.

## Other sources investigated

| Source | Finding relevant to this application |
| --- | --- |
| FINRA / TRACE | Public developer fixed-income datasets include aggregates; they do not establish an unrestricted universal per-ISIN quote feed. TRACE access/licensing is separate. [Documentation](https://developer.finra.org/docs) |
| Bondsupermart | Public pages are not permission for automated ingestion; [terms](https://www.bondsupermart.com/bsm/information/terms-and-conditions) restrict automated monitoring/copying without permission. |
| Börse Stuttgart | Direct public request returned 403. No access control was bypassed. |
| Börse Hamburg | BMW public page returned dated quotes and percent units; no supported free commercial API was established. |
| Borsa Italiana / EuroTLX | Volkswagen page returned clean-price, bid/ask and date information. Website availability does not establish automated redistribution rights or universal coverage. |
| Luxembourg Stock Exchange | Selected public instrument references/prices, sometimes indicative; not established as a universal free API. |
| Cbonds, Bondfish, BondByISIN | Paid services or limited trials/allowances; no proven permanent free general solution. |
| EODHD, Twelve Data, Alpha Vantage | Free stock/reference/yield coverage does not demonstrate current prices for arbitrary corporate ISINs. |
| OpenFIGI | Identification, not a market-price feed. |
| FRED, sovereign yield APIs | Curves and yields cannot substitute for individual bond quotes. |
| Xignite, FactEntry, EDI, ICE/LSEG | Commercial data offerings, not a verified free solution. |
| DBnomics | German-series mirror was less current than the official endpoint tested. |

## Existing Morgan instruments

Both identifiers were absent from the aggregator under both identifier formats.
Public institutional holdings reports identify these as bank/negotiable-CD issues,
which must not be substituted with another Morgan Stanley corporate bond:

- `61768UU47`: [Palo Alto holdings report](https://www.paloalto.gov/files/assets/public/v/1/administrative-services/financial-reporting/investment-reports/quarterly/2026/website-2026-3rd-quarter-portfolio-holdings.pdf).
- `61690D6W3`: [Mariposa County investment report](https://www.mariposacounty.gov/DocumentCenter/View/103032/EOM-Investment-Report---September-2026).

These are identification evidence, not current quote feeds or proof of the user's
net coupon receipts. No stored classification or coupon schedule was changed.

## Acceptance gate for future adapters

Require exact ISIN/CUSIP identity, denomination, actual observation date, quote
source/type (reference, trade, bid/ask or indicative), units and clean/dirty basis.
For clean quotes, obtain independently verified accrued interest and settlement
conventions; do not infer them from yield or assume semiannual cash flows.
Reject stale, future, mismatched and unavailable observations. Special structures
need their own index/factor rules. A broker's sell valuation can differ from a
daily reference or last trade and must not be promised to match.

Value nominal principal times price-per-100 with accrued interest included exactly
once. Preserve dated FX, partial sales, fees, income attribution and TWR semantics.
New financial adapters require isolated calculation and backup-compatibility tests.
Do not retrofit today's quote into past dates or silently convert existing holdings.
Show the verified price/date/source for confirmation before enabling market mode;
unsupported securities remain clearly identified purchase-cost entries.
