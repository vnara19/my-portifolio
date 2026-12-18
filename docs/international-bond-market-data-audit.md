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

## Additional sources and reproducible checks

The subsequent requirement is complete supported-instrument coverage, not a
partially activated valuation feature. No new runtime adapter is enabled while
that acceptance condition remains unmet. Brokerage access is optional and is
not a prerequisite for evaluating public data providers.

### Eulerpool: advertised routes versus actual service

The [fixed-income landing page](https://eulerpool.com/financial-data-api/fixed-income-data)
advertises per-ISIN bond prices. The live public OpenAPI specification at
`https://api.eulerpool.com/api/1/documentation/yaml` lists bond search and yield
curves but no individual bond-price route. The advertised
`/api/1/bonds/{isin}/price` returned a route-level HTTP 404. The official Go SDK's
`/bonds/prices/{isin}`, `/bonds/profile/{isin}` and `/bonds/ticks/{isin}` paths also
returned route-level 404 responses. This does **not** establish that the specific
Morgan ISIN is missing: the routes themselves were not available. The documented
bond-list route returned 401 without a key. No account or API key was created;
no paid tier was purchased. This source is not confirmed as a pricing solution.

### SQX, Leeway and other newly reviewed candidates

- [SQX Pricing API](https://www.sqx.com/developers/guides/pricing/) documents
  ISIN/CUSIP pricing, including CDs. Anonymous requests for the exact Morgan
  identifiers were refused at the access gateway (403), so security-level
  coverage remains untested. No key or registered source address was available;
  API terms/pricing do not establish perpetual free access. Public website
  availability is not authenticated API entitlement.
- [Leeway's bond endpoint](https://leeway.tech/data-api/anleihen) documents
  `/api/v1/public/bond/{isin}` and advertises 50 free queries per day. A provider
  token is required. Its published example has a price but null observation and
  update dates and an unavailable maturity. Therefore the example alone does not
  establish a usable dated quote; actual responses must be tested. No token was
  available during this audit. Do not treat government-tenor yield series as
  prices for individual sovereign issues.
- [London Strategic Edge corporate bonds](https://www.londonstrategicedge.com/docs/corporate-bonds/)
  documents a free reference collection with 192 series, with the displayed
  archive ending 20 November 2026. This is not demonstrated universal daily ISIN
  coverage. Access requires a key and no authenticated sample was obtained.
- [Oanor Bond Pricing](https://www.oanor.com/api/bond-api) computes a model price
  from user-supplied yield and contract inputs; it is not an observed market feed.
- [Finnhub's pricing table](https://www.finnhub.io/pricing) places global bond
  profiles, prices and ticks outside the free-plan coverage. No subscription was
  purchased and no authenticated entitlement was tested.
- [Bigdata.com terms](https://bigdata.com/terms-and-conditions) require a separate
  enterprise agreement to power a product. Initial credits do not establish an
  ongoing free portfolio-data licence. No account or paid agreement was created.

### Direct regulatory trade files

The [MarketAxess public download instructions](https://www.marketaxess.com/pdf/Post-trade-data-download-instructions.pdf)
document anonymous dated CSV downloads for TRAX_APA, TRNL_APA, MA_MTF and MANL.
All four 17 December 2026 files downloaded successfully in bounded requests:
54,481, 70,053, 4,483 and 3,623 CSV records respectively. Exact-ISIN matching
against the 63-instrument sample found 107 records across 36 instruments; each of
those 36 had at least one same-day execution in the files. Neither Morgan matched.

These are execution records, not a complete daily evaluated-price service. Some
records were published days or weeks after execution. The matching records use
98 PERC, five MONE and four BAPO price notations: a basis-point spread is not a
percent-of-par price. Publication time must never replace execution time. Price
conventions, cancellations/amendments, settlement and the relevant reuse terms
must be checked before using a trade. No application job downloads these files.
This evidence does not establish that the missing securities never trade.

[Euronext](https://www.euronext.com/en/data/pricing-specs-agreements/mifid-ii-compliant-data)
also documents free delayed trade downloads with a limited publication window.
They cover that venue's published activity, not every international bond or a
guaranteed daily mark for an inactive security.

### Direct fund holdings

The official [AGG holdings download](https://www.ishares.com/us/products/239458/ishares-core-u-s-aggregate-bond-etf/latest-holdings.csv)
returned a 17 December dated file of approximately 3.7 MB. It matched 19 sample
ISINs and neither Morgan. Its header contains market value, par value and FX but
no individual Price column or standalone accrued-interest amount. The fund page
also explains that vendor-price dates can differ from the displayed holdings
date. A ratio inferred from that file is not accepted as a dated, verified clean
price. ETF share prices are never used as bond-price substitutes.

### Read-only audit runner

`scripts/audit-bond-market-sources.ts` supports explicit live checks against
Atlantis or Leeway and offline provider-response inspection. It has no database
client, no position mutations and no valuation activation. Live runs are limited
to 20 checksum-valid ISINs, sequential single-attempt bounded requests, and stop
on authentication or rate-limit errors. Without `--live`, it makes no requests.
It never prints authenticated URLs, credentials or provider error bodies.

```sh
node --import tsx scripts/audit-bond-market-sources.ts
node --import tsx scripts/audit-bond-market-sources.ts --live --provider leeway US912810RK60
node --import tsx scripts/audit-bond-market-sources.ts --offline /private/tmp/bond-fixtures.json --as-of 2026-12-18
```

Leeway reads `LEEWAY_API_TOKEN` only from the process environment or the ignored
`.env.local` file. No credential should be sent in chat or committed. Offline
fixtures are arrays of `{identifier, provider, payload}` records, maximum 100;
provider payloads remain private local research artifacts.

Eleven synthetic offline cases checked exact identity, boolean/missing price,
future/stale/impossible dates, ambiguous price basis, inconsistent clean/dirty
interest, universe-date provenance, assumed accrual and update-only timestamps.
All rejected cases were flagged and every case retained valuation activation
disabled. The 63 cached live responses were also inspected without more network
requests or financial writes. An issue-free inspection is not financial-adapter
approval: contractual verification and source licensing remain separate checks.

### Follow-up: public access versus integration access

Further review on 18 December did not establish a free universal integration:

- [SQX Bonds](https://www.sqx.com/bonds/) advertises free website reference data
  and evaluated price updates. Its documented [pricing API](https://www.sqx.com/developers/guides/pricing/)
  explicitly requires an issued API key. The public website offer does not prove
  a free API entitlement or permission to redistribute its prices. Neither Morgan
  has been validated through an authenticated SQX response.
- [FINRA's developer documentation](https://developer.finra.org/docs), under
  TRACE, explicitly separates TRACE access from the general API platform. Public
  aggregate datasets are not a replacement for individual-security prices.
- [fairCT's published roadmap](https://www.fairct.org/) targets 24 March 2027 for
  go-live. Released API specifications and UAT are not evidence of a production
  price feed available on the audit date.
- [Leeway's pricing page](https://leeway.tech/payment/plans?data=api) separates
  the free DAX-40 website package (no API access) from paid data API packages.
  Its free-call documentation does not resolve that entitlement discrepancy.
  The user rejected narrow coverage and low quotas; Leeway is not the selected
  integration and no signup or key is required to continue other research.

Exact ISIN and CUSIP searches for both Morgan instruments again found dated
municipal holdings reports, rather than a verified current public quote feed.
Their absence from those searches is not proof that no vendor covers them.
No website HTML, old holdings report, assumed accrued interest or marketing
coverage claim has been promoted into application valuation. No user portfolio
records were changed by this follow-up.
