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

## Expanded user sample and independent controls — 18 December 2026

The user supplied 18 further identifiers and confirmed that partial automatic
coverage is acceptable only if it covers the large majority, without new purchase
fields or a manual-market-pricing workflow. The following are lookup results,
**not permission or a decision to activate portfolio valuation**.

| Identifier | Instrument | Public API result |
| --- | --- | --- |
| US900123AY60 | Türkiye 2036, USD | Dated price; clean basis flagged confirmed; accrual uses conventions |
| XS1837994794 | Romania 2048, USD | Dated price; clean basis explicitly sourced to exchange |
| US91086QBE70 | Mexico 2045, USD | Dated price; clean basis flagged verified; accrual uses conventions |
| US105756BB58 | Brazil 2034, USD | Dated price; clean basis flagged confirmed; accrual uses conventions |
| US912810RK60 | US Treasury 2045, USD | Dated price; also independently found in the existing official Treasury feed |
| FR001400XJJ3 | France 2056, EUR | Dated price; clean/dirty basis unconfirmed |
| XS2259191430 | Hungary 2050, EUR | Dated price; clean/dirty basis unconfirmed |
| US68389XCE31 | Oracle 2031, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US345370CS72 | Ford 2046, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US458140CM03 | Intel 2054, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US94974BGT17 | Wells Fargo 2046, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US38141GVS01 | Goldman Sachs 2045, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US06051GFC87 | Bank of America 2044, USD | Price and clean-basis flag; universe-date provenance requires verification |
| US931142CM31 | Walmart 2038, USD | Price and clean-basis flag; universe-date provenance requires verification |
| XS2760775549 | Rentenbank 2031, USD | Dated price; clean basis explicitly sourced to exchange |
| XS2152932542 | Deutsche Bahn 2027, EUR | Dated price; clean-basis reconciliation; accrual uses conventions |
| EU000A3K4DS6 | European Union 2027, EUR | Dated price; clean basis explicitly sourced to exchange |
| IE00BV8C9B83 | Ireland 2037, EUR | Dated price; clean/dirty basis unconfirmed |
| US61768UU475 | Morgan Stanley Private Bank 2030, USD | HTTP 404; no current public API price found |
| US61690D6W39 | Morgan Stanley Bank 2030, USD | HTTP 404; no current public API price found |

All 18 additional user securities returned a price dated 17 December 2026.
Fifteen of the 20 instruments including the Morgan controls had a known-basis
flag; three had an unconfirmed basis and two were absent. This is not a statement
that 15 are ready for financial integration.

Independent exchange pages for
[France](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/FR001400XJJ3-MOTX.html?lang=en),
[Hungary](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/XS2259191430-MOTX.html?lang=en),
[Ireland](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/IE00BV8C9B83-MOTX.html?lang=en),
[Romania](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/XS1837994794-MOTX.html),
[Rentenbank](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/XS2760775549-MOTX.html?lang=en)
and the [European Union](https://www.borsaitaliana.it/borsa/obbligazioni/mot/euro-obbligazioni/scheda/EU000A3K4DS6-MOTX.html?lang=en)
show clean quotation conventions and separate accrued-interest information.
This verifies the existence of an alternative information source, not a match
between every aggregator observation and that venue's price. Last trade, official
close and reference price have separate dates; settlement-date accrued interest
can differ from valuation-date accrued interest. They must not be mixed silently.
The [Borsa Italiana disclaimer](https://www.borsaitaliana.it/varie/disclaimer/disclaimer.htm)
restricts systematic downloads, network storage and commercial reuse; it is not
an established free scheduled backend feed for this product.

### Wider sample

An additional 16 independent securities were tested via the public API:

```text
US822582BQ44 XS2049616894 XS1955187932 DE000A1UDWN5
AT0000A2VB47 AT0000A269M8 PTOTE5OE0007 NL0000102234
NL0015031501 BE0000291972 BE0000352618 FI4000527551
US00206RLJ94 US023135BT22 US30231GBG64 US10373QBL32
```

These add Shell, Siemens, Austria, Portugal, the Netherlands, Belgium, Finland,
AT&T, Amazon, Exxon Mobil and BP. All 16 returned dated observations; nine had
a known price-basis flag and seven did not. Zero-coupon securities are included
as controls: a zero coupon must be verified, not inferred from a missing field.

Deduplicating the original 30-security sample, the 20-security user sample and
the additional 16 gives **63 distinct instruments**: 61 with a returned price,
60 with a 17 December date, 35 with a confirmed/verified price-basis flag and
26 with an unconfirmed basis. The remaining two are the Morgan instruments.
The expired Microsoft control retains an old observation and is not current
coverage. These are convenience-sample results, not a statistical guarantee of
coverage for all bonds. No API snapshots or user holdings have been committed.

The live existing `readUsTreasuryPrices` adapter separately returned the exact
`912810RK6` contract, 2.5% coupon, 15 February 2045 maturity and an official
18 December 2026 reference date. No user position was created or converted.

### IBKR route for the two current holdings

The [IBKR bond-data FAQ](https://www.interactivebrokers.com/support/faq/content/market-data-package-need-see-35796995)
says US/EU bond quotes are fee-waived on most accounts, subject to permissions.
However, [IBKR distinguishes on-platform from API data](https://www.interactivebrokers.com/docs/market-data/tws-data-vs-api-data):
free data displayed in the trading application is not automatically licensed for
API use. Neither free API access nor availability of these exact two quotes has
been verified in the user's authenticated account. No paid subscription was added.

The strongest account-specific candidate is a reporting integration:
[Flex Open Positions](https://www.ibkrguides.com/reportingreference/reportguide/open%20positionsfq.htm)
documents ISIN/CUSIP, currency, report date, quantity, multiplier, mark price,
position value and accrued interest. This is closing/report data, not a public
live feed for arbitrary bonds or other users' holdings.
[Flex Web Service](https://www.ibkrguides.com/orgportal/performanceandstatements/flex-web-service.htm)
can retrieve a saved reporting query using a revocable token. It does not need
order-placement access. No connection or token has been created in this audit.

For a read-only validation export, select Activity Flex Query, Open Positions,
Summary detail, native currency, report date, ISIN, CUSIP, Conid, description,
quantity, multiplier, mark price, position value and accrued interest. Exclude
cash movements, trades, tax records and unrelated report sections. If the portal
supports filtering, restrict the report to the two identifiers. An actual report
is needed to validate nominal units and whether accrued interest is already in
the position value; adding it twice would misstate NAV. Keep exported reports
and tokens in ignored local storage, never chat output or version control.

Pending validation of the account-specific data and a deployable public source,
no new automatic market valuation, background download or manual pricing field
has been enabled. The generic entry form and all financial records are unchanged
by this expanded research.
