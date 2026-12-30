# Architecture and behavior

## Runtime

Next.js App Router, React and TypeScript provide the application. Prisma with the
PostgreSQL driver adapter connects to Neon. Better Auth stores users, credentials,
sessions and rate limits in PostgreSQL. Public email/password registration is available from the sign-in form and requires
a separate sign-in after account creation. New users receive an empty, user-scoped
portfolio. Quote synchronization covers the latest month of every user and deduplicates
shared symbols. Registration rejects duplicate emails after trimming whitespace and ignoring letter case,
validates email syntax and password strength on the server, and limits signup attempts.
Email ownership is unverified, as the product intentionally has no email-delivery flow.
The interface is English and dark-only.

Vercel hosts the application. GitHub stores source and triggers deployments:
`dev` → Preview → Neon `development`; `main` → Production → Neon `production`.
Production releases require user approval. Provider jobs have manual GitHub Actions
and an optional Neon entry point; an active unattended schedule must be verified separately.
No credential or service owned by the original collaborator is required.

Functions deploy to `gru1` (São Paulo), alongside the current Neon database in
AWS `sa-east-1`. Keep compute near the database to avoid an intercontinental
round trip for every query. Moving the database to Europe is a separate migration,
not necessary to improve navigation against the existing database.

Dynamic routes have lightweight, prefetchable loading shells. Quote-refresh
status streams independently so its audit queries cannot block the page content.
Independent overview reads run concurrently, and the Positions editing catalog
starts alongside month selection. No cross-request cache of private portfolio
data is introduced; session verification and user scoping remain unchanged.

## Product boundaries

The product is investment-only: Overview, Positions, Quotes and Settings. Removed
family, payroll and standalone pension screens/routes are not exposed. Their
historical database tables and data remain untouched. A pension asset may remain
part of the investment portfolio. Salary tracking and a TradingView-inspired
redesign require separate specifications.

## Portfolio presentation

Settings exposes the tolerance band, imported backup versions, backup tools and account controls. Saving it updates only the active plan's
tolerance, without validating or modifying hidden allocation weights. Existing
classification, strategy and target data remain compatible with stored backups.
Overview allocation always uses the overall portfolio and offers only Class and Currency views; it shows current holdings only.
Target charts and buy/sell recommendations are not displayed. No target plans are
created just by visiting Settings.

## User data

All portfolio reads and writes pass through user-scoped database access. Public
provider quotes are shared by symbol; a manual quote is user-specific. Editing uses dated reporting months without manual month locks. Liquidating a position records a full withdrawal
and preserves history; deleting a record has a different meaning.

Keep legacy classification keys and backup IDs stable. `englishLabel` translates
built-in display labels without changing stored categories. API field names,
route/query keys and official CSV headers are contracts, not interface copy.

## Precision and calculations

Use decimal arithmetic for investment valuation and integer cents where required.
Use an average-cost basis for withdrawals and realized returns. Internal transfers
do not count as fresh capital. Automatic accrual uses CDI or annual fixed rates,
252 business days and the Brazilian holiday calendar. Preserve known balances when
rates are incomplete. English formatting does not change currency or market rules.

## Updates

Navigation reads database prices; the authenticated opening check refreshes due
public quotes used by the user's current holdings and the reporting FX rates. It
skips historical backfills and global rate maintenance and signals the client to
refresh only when quotes changed. The job uses a
PostgreSQL execution lock, fetches due symbols and retries failures with backoff.
Market quotes become due after five minutes; daily reference FX is checked every
50 minutes. The authenticated visible-page check runs every 30 minutes and on
return to the tab, with the shared database lock preventing duplicate provider
requests across users/tabs. A five-minute batched crypto price request is about
8,928 calls in a 31-day month before retries and separate search/history requests,
within the cited CoinGecko Demo 10,000-call allowance for the price request alone.
This is a sustainable polling target, not a guaranteed maximum or real-time feed.
No active unattended Preview scheduler is configured: Vercel configuration has no
cron, and the repository workflow is manual-only. Historical failures retry after one day.
Selic is informational and does not directly reprice positions. CDI data feeds
eligible automatic-accrual positions. UI update age refers to a successful quote
write relevant to that user's symbols.

## Backups

Restore validates input, summarizes it, then applies a user-scoped transactional
replacement. Existing version-5 exports remain compatible. Financial backups are
local/private data and never source-controlled. Export a new backup before risky
production data changes.

## Reporting currencies

Overview reports USD as the primary currency, with EUR/BRL equivalents for total
value. Gain cards use one EUR accounting reference, display its current USD
equivalent first and its EUR amount second, and share a return percentage. This
is the explicitly selected reporting convention, not an independent USD inception
return. Acquisition cost uses each transaction's historical reference-currency
rate. Contributions increase cost rather than profit; partial sales remove
proportional average cost. Purchase commissions are realized expenses, removed
from open principal once; sale proceeds already include their fees. Paid generic
income is realized; capitalized income remains in holding value.

Incomplete transaction quantities, missing historical FX and transfers without
carried acquisition cost make gain metrics unavailable rather than estimated.
Daily gain uses current open quantities and prior prices, separating new purchase
principal from fees. Recent completed closing sessions replace stale intraday
observations. Portfolio TWR links daily returns with gross inflows at day start
and gross outflows at day end, including the first funded day. Annualized return
is calendar-day XIRR on dated funding and ending value. See
[performance methodology](performance-methodology.md) for boundaries, validation
and the independent CSV replay. The S&P 500 total-return comparison uses the same
EUR reference and start boundary. Storage remains BRL. Native asset returns and
USD monthly balance changes retain their own reporting-currency meaning; they
must not be confused with the Overview's common EUR-reference TWR.

The quote job always includes USD/EUR when a reporting month exists. EUR uses daily
ECB reference data via Frankfurter (no API key), with Yahoo fallback. Missing
month-end FX is backfilled; current rates must never stand in for historical rates.
Existing non-carried and manual monthly observations take precedence.

The overview information strip displays USD/BRL, EUR exchange rates, Bitcoin in USD, Selic and the position count.

## Position creation

Add position retains the existing investment fields and single-page form. For a portfolio with integrated cash enabled, an insufficient-balance popup appears only after submission. It prefills an editable deposit date and exact native shortfall. Cancel saves neither the trade nor a deposit; Add saves both atomically. BRL/USD/EUR cash is a separate ledger, not another investment position. Legacy static cash holdings remain readable and require explicit reconciliation before cash activation.
Relevant ticker, name, quantity/balance, currency, maturity and allocation
fields retain their validation and quote verification. There is no separate review
step. New positions do not ask for institution or strategy: they use a user-scoped
Portfolio/Main storage account and no strategy. Existing accounts and historical
positions are unchanged. Integrated cash adds investment funding and withdrawals only; salary tracking remains retired.
The overview information strip no longer displays an institution count.

New-position creation no longer exposes manual allocation controls. Existing
catalog classifications are retained; cryptocurrency, cash and explicitly selected
stocks receive their known default class. ETF wrappers do not imply equity
exposure: without verified fund metadata, a new ETF remains unclassified. New
positions can therefore have no allocation rows, while manual edits retain their
existing validation. No existing positions are reclassified by this UI change.
Quoted assets use the existing catalog identity, provider name when available, or
the verified ticker as a fallback; manual names remain for private balances. Tesouro Direto names come from the
official security catalog.

## Market listings and European assets

New quoted positions select US Market, Brazilian Market or European Market rather
than choosing stock versus ETF in advance. Legacy kind keys remain valid. Yahoo
instrument metadata identifies stocks/ETFs, trading currency, name and exchange.
Issuer-backed public listing references supplement exposure data for supported
funds; an ETF wrapper alone never implies equity exposure. Brazilian FII legal
product names can identify real-estate funds; a ticker ending in 11 is insufficient.
Unknown fund exposure remains Unclassified. Issuer references override erroneous
wrapper metadata (for example a physical-gold ETC reported as EQUITY).

European listings retain exchange-qualified symbols. The picker offers verified
reference listings, with manual entry for other supported exchanges. It does not
guess where a broker executed a trade. Trading currency comes from the actual
listing, independently of the fund's base currency. EUR/USD/BRL observations are
converted to BRL before valuation; GBP/GBX and unknown currencies are rejected.
European quote types use an EU_ prefix to keep both EUR and USD European listings
on their Yahoo route, separate from the US Finnhub and B3 chains. Historical EUR
quotes use historical FX, never a current rate or an unconverted EUR amount.

Identity, currency, wrapper and exposure are included in user/month-bound signed
ticker proofs. The server uses verified names/types/currencies and reconstructs
new-position allocations from those claims. A client cannot relabel the metadata.
Existing monthly/manual quotes remain authoritative for that month's valuation;
existing portfolio records are not bulk-renamed or reclassified. Public listing
lookups have a short bounded cache; private portfolio responses are not shared.
The legacy Reserva taxonomy key is displayed as Commodities without rewriting data.
No new subscription or broker credentials are needed for this integration. Yahoo
availability and reference coverage are limited; complete worldwide UCITS metadata
is not guaranteed.

European Market now searches the provider catalog from a single ticker field.
Search candidates are not trusted quote identities: selecting an exchange-qualified
symbol invokes the existing quote verification and signed save proof. The issuer
reference catalog supports classification only and does not restrict search results.

European bare-ticker resolution now verifies each candidate's actual trading currency
and prefers matching EUR products on Xetra, then Paris/Amsterdam/Milan. Ambiguous
major-venue products remain explicit choices with currency shown; exchange-qualified
symbols remain an override. See spec 109 for bounded public metadata caching, venue
preference and reviewed issuer sources. Description-based fund classification augments
issuer references conservatively. New market positions with unknown exposure are
rejected before writes; client allocations cannot bypass signed classification.

Market purchase entry (spec 110) uses native-currency execution price, fractional
quantity, commission and acquisition date. The write boundary validates currency,
obtains dated FX before the transaction and records fee-inclusive acquisition cost
in existing PositionTransaction.amountBrl, with native breakdown in note. Current
position value excludes fees. The average-cost gain ledger, Overview allocations,
undo and backup v5 consume/preserve the existing fields; no migration is required.

Market trade entry (spec 112) adds Buy/Sell to the same single-page form for US,
Brazilian and European listed assets and cryptocurrency. Additional buys append to
an existing holding; sales use WITHDRAWAL and net proceeds after commission. The
USD average-cost ledger releases proportional acquisition basis into realized gain
and retains remaining basis for unrealized gain. Full sales preserve history.
Sales cannot precede ownership or exceed units held on their execution date. Month
edits are serialized per user to prevent concurrent overselling and spending the same cash twice. Active cash books debit fee-inclusive purchases and credit net sales in their actual payment currency. Historical holdings in
a single non-default account can be resolved unambiguously; multiple-account
holdings require selecting the corresponding position. Version-5 backups remain importable; new exports use version 7.

Cash entry routes to the cash ledger and retains native currency units. Dated
USD/EUR reference snapshots accompany cash movements, so changing Settings or
refreshing a quote does not rewrite external funding. Explicit exchanges record
actual paid/received amounts and any separately denominated fee. An exchange never
happens just because the user changes the reporting currency. Only currencies
with movements appear; zero balances retain their history. Existing static cash
asset keys remain compatible without being silently converted or removed.

## Tesouro Direto acquisitions

The authenticated catalog and current quote checks use the compact official
`/o/c/rentabilidades/` snapshot, with a five-minute cache and concurrent request
sharing. Historical backfills retain the official Tesouro Transparente CSV.
The catalog includes outstanding securities outside the current offer, marked
Existing holdings only. Security IDs still use the exact official type and final
maturity date; RendA+ target years identify the start of income, not final maturity.
Current portfolio valuation uses the official gross redemption price.

The purchase form captures original date, units in increments of 0.01, unit
acquisition price, contracted annual rate and costs paid at acquisition. An optional
statement principal preserves rounding differences from unit prices shown with two
decimals; mismatches outside that rounding tolerance fail. BRL and fixed-income
classification are automatic. Separate historical purchases become dated ledger
entries, retaining their rate/indexer and native cost breakdown in transaction notes
through backup, restore and undo. Acquisition costs feed the existing gains model;
current market prices never replace original purchase cost.

The early-redemption table estimates IR/IOF from recorded purchase lots and B3
custody from marked balances and an estimated next-business-day settlement.
Standard Prefixado, IPCA+ and IGP-M titles use 0.20% a year. Selic's BRL 10,000
exemption is allocated proportionally across all Selic holdings recorded for the
signed-in investor, across accounts and maturities. Renda+ uses 10/20-year bands
and Educa+ uses 7/14-year bands. Their 60-day lockup and income conversion limits
remain enforced. Coupon titles reset estimated unpaid custody at scheduled coupon
payments, advanced to a business day. Zero custody still produces a net value.
These are estimates using the current marked balance, not a reconstruction of
private daily custody charges, paid fees or investments held outside this portfolio.
No projected IPCA/Selic cash-flow or guaranteed future indexed return is inferred.

When the current listing is unavailable, the dated official CSV also provides
purchase prices, purchase rates and the indexer. Catalog metadata matches the
quote date and never uses future rows for a historical query. Form labels identify
the quoted date rather than implying a historical observation is a live offer.


Treasury acquisition inputs are manual: purchase date, titles purchased, price per
title and contracted yield. New form submissions use quantity × unit price,
zero purchase commission and no principal override. Historical acquisition fees
and exact-principal adjustments remain supported by the ledger and backups. The form has no public-offer autofill or explanatory paragraphs below inputs.
Official prices still power portfolio valuation and the security catalog; they never
replace the personal acquisition data. Yield labels distinguish IPCA/IGP-M and Selic
spreads from fixed annual yields. Official indexer display labels normalize Prefixado,
Selic and acronyms without changing provider values or stored security identities.


## Brazilian bank deposits

Brazilian Fixed Income covers CDB, LCI and LCA with principal and interest paid at
maturity, in BRL. Product, issuer, invested principal, purchase/maturity dates,
rate and redemption are explicit. New contracts use 252 Brazilian business days;
legacy 365-calendar-day terms remain readable without rewriting saved contracts. It generates a
lot-specific asset name, automatic fixed-income allocation and dated original cost.
A nullable fixedIncomeContract JSON column preserves the terms through backups.
Purchase corrections update the original transaction and contract together. Moving
the purchase date rebuilds that holding from the earliest affected month and
retains its transaction identity. Purchases with recorded withdrawals or linked
transfers require reconciliation before contract terms can be changed. Purchase
FX uses a stored same-day USD/BRL fixing when available, with a bounded
historical fallback during provider interruptions.
No CRI/CRA coupon, amortization, bank-account connection or net-redemption tax
calculator is implied by this form. US/European direct bonds remain separate work.

CDI uses observed BCB SGS 12 daily rates. New fixed and IPCA contracts use 252
Brazilian business days and stop at maturity. IPCA balances stop all accrual,
including the real-yield component, after the latest published SGS 433 month.
Published monthly inflation is allocated across Brazilian business days within
that month, multiplied by the contracted real-yield factor. Weekends and holidays
add no factor for business-day contracts. Saved legacy calendar-day contracts keep
their recorded convention. This is a gross reference calculation, not confirmation
of an issuer-specific anniversary/lag calculation or a bank redemption quote.
Gaps inside observed inflation coverage fail without replacing the known balance.
Contract holdings are recalculated from original dated cash movements across
reporting months so late inflation releases are not permanently lost at rollover.
The income panel shows the last accrual date and published inflation reference.
The automatic quote job refreshes both rate series.

The asynchronous open check also refreshes the signed-in user's structured bank
deposits, reusing the three-hour shared rate cache, and refreshes the view only when
balances/errors change. It does not run a full market quote sync or block page
navigation. Scheduled rate jobs still perform portfolio-wide refreshes.

## International bonds

The general international-bond automatic market-pricing investigation was cancelled
on 18 December 2026. Its standalone diagnostic script and research report were
removed. Generic bonds retain purchase-cost valuation and the bilingual notice
"Purchase-Cost Tracking · No Automatic Market Pricing". Existing official Treasury
pricing, legacy valuation/backup compatibility and all recorded financial data
remain unchanged.

International Bonds combines direct sovereign, corporate, agency, municipal,
supranational, negotiable CD, covered and securitized holdings. Issuer country and
USD/EUR denomination are independent. ETFs remain in their market categories.
The manual form accepts any checksum-valid ISIN/CUSIP, not just reference examples.
An authenticated same-origin `/api/bonds/reference` lookup accepts checksum-valid
ISIN/CUSIP identifiers. OpenFIGI supplies instrument identification (not a presumed
legal issuer or terms parsed from ticker text); U.S. Treasury Fiscal Data supplies
confirmed sovereign terms by embedded/entered Treasury CUSIP. Queries run in
parallel with bounded timeouts and an in-memory TTL cache. Additional live issuer
adapters read NTMA's current benchmark table, German Finance Agency factsheets
and the public ESM/EFSF transactions catalog. Every adapter matches the exact ISIN
inside its source before accepting terms. Country prefixes only select which source
to query; they never determine issuer country or currency. Shared catalog requests
are deduplicated and cached for one hour; failed requests are cached for 30 seconds.
Reads are capped at 2 MB and 6.5 seconds. No login, disclaimer acceptance, blocked
endpoint bypass or paid subscription is used.

Reviewed issuer/regulator references supplement Brazil 2037, Ireland 2037,
Citigroup 2028, the French 0% OAT 2032, Italian BTP 2051 and Spanish government
2028. Their existing source links distinguish these stored references from live
issuer adapters. Irish and Brazilian coupon schedules now supplement the prior
partial references. Reference anchors are rolled along the confirmed contractual
schedule rather than frozen in a past year. The French and Spanish live endpoints
returned 403/500 during integration; the reviewed records do not pretend those
services are connected. No universal corporate security-master coverage is claimed.

NTMA parsing excludes amortising/retired/floating tables. German parsing isolates
contractual table keys from unrelated price-history tables, verifies the government
issuer/currency and recognizes explicitly stated zero coupons. Neither minimum
trade size nor denominations dependent on a broker's unit convention are filled.
ESM/EFSF country and coupon frequency remain manual when absent. Conflicting
reopening rows are rejected. No personal purchase terms are fetched or inferred. No purchase amounts, dates or receipt interest are sent to providers.
ESMA queries returned HTTP 502 during verification and are not presented as an
operational provider. Paid services are not enabled. No universal free security
master or complete coupon-calendar coverage is claimed.

Only empty, untouched fields are auto-filled; identifier changes abort old lookups
and reset the prior instrument. Conflicting provider terms are left manual. Each
lookup reports source links and partial/unavailable results without blocking manual
entry. Neither ISIN prefixes nor auction prices/minimum bids are used to infer
issuer country, personal purchase cost or face value per bond.

All position categories show live required/complete field indicators and a compact
footer with outstanding fields. Add is disabled while validation is incomplete;
server validation remains authoritative. Bond entry validation shares the contract
schema, checks monetary relationships and regular coupon schedules, and requires
the existing regular-coupon fields for Fixed Coupon entries. Other structures keep
manual receipts. Blank selectors do not imply USD/corporate/fixed terms for an
unknown identifier. Date controls clear their underlying value on invalid partial
input, preventing an earlier valid date from silently keeping Add enabled.

Citigroup fixed-coupon terms are verified against
the SEC note (4.125%, semi-annual, 30/360 US, maturity 2028-07-25).
It does not claim to verify arbitrary issuer terms or provide an automatic price feed.

Tagged international-bond metadata shares the existing nullable fixedIncomeContract
JSON column. Brazilian contract readers reject this separate shape. No database
migration or backup-version change is required. Acquisition lots preserve face
amount, acquisition date (settlement date for legacy market records) and the total paid in the bond denomination, including
fees and accrued interest. ECB reference FX converts reporting values; a broker's
EUR payment conversion is not a change in the bond denomination.

Legacy market-tracked holdings retain their dated observations and receipt workflow.
New International Bonds entries use `valuationMode: Cost` with an empty quotation
array. The Current Price section is absent. Purchase Date is the actual acquisition
date (stored in the legacy `settlementDate` timeline key); no settlement date or
settlement-based purchase-interest calculation is inferred. Receipt interest is
entered per bond, except zero-coupon holdings which require no prepaid coupon.
The remaining form fields and regular coupon terms are unchanged.

For legacy market tracking, stored observations remain full monetary holding values including accrued interest
and any principal/index factor. Holdings accept fractional quantity and face value per bond. Legacy market-tracked
holdings accept dated price observations as before. Dirty prices already
include interest; clean prices add contractual 30/360 US accrual or explicitly
entered broker accrual. Total paid is the actual debit, including interest and fees.
New entries require maturity; legacy perpetual records remain readable. The source
is recorded internally without an IBKR default or a source input. Values are user-scoped;
no daily market price or yield is invented. The current open month refreshes FX on
the existing asynchronous open check while retaining the native quote's date.
A new acquisition is not daily compounded using the Brazilian deposit engine.

The bond panel records actual coupon receipts separately from principal repayments,
atomically with the post-payment full holding valuation. Coupons have zero quantity
and count as realized income after recovering any interest paid at acquisition.
The form records that prepaid interest separately within the total paid. The former
Interest Basis selector is replaced by purchase accrued interest per bond, in the
regular coupon section (or the purchase section for other structures). A value
entered from the purchase receipt is multiplied by fractional quantity before
storing total prepaid interest; it is not added again to the total paid. The same
field is not duplicated. New cost-tracked purchases use the actual receipt interest
rather than assuming Purchase Date is a settlement date. The
gains engine removes the recovered portion from acquisition cost exactly once.
Principal repayments remove face quantity and average
acquisition cost; a full redemption requires zero remaining valuation. Repeated
cash receipts cannot be confirmed twice for the same scheduled entitlement. In an active cash book, confirmed coupons/redemptions credit the native cash ledger once, linked to the investment receipt; they are not external deposits or automatic reinvestments. Generic balance edits,
transactions and liquidation are blocked for bonds to preserve native face semantics.

Current totals and overview fixed-income allocation use the latest saved full
valuation for legacy market holdings, or remaining acquisition cost for cost
holdings, converted with reporting FX. Gains use the original acquisition FX and
recorded actual receipts. Cost detail return includes actual coupon and principal
receipts; forecast coupons never enter recorded performance.
Optional regular fixed-coupon terms preserve annual rate, frequency, an anchor
coupon date and interest basis in the existing JSON contract. Contractual coupon
schedules, remaining principal and original gross gain to maturity are calculated
without reinvestment or taxes and assume full contractual payment. Scheduled dates
are not broker credit dates and do not insert cash receipts. 30/360 US accrual is
available only from verified reference terms in new entries; other bases require
broker accrued interest. Existing stored contracts retain their original basis.
Irregular schedules and non-fixed structures do not use this calculator. Price
observations are never rolled forward with accrued interest to invent a current
market price. Legacy backups without the optional terms still restore.
Yield to maturity, projected floating/indexed cash flows, automatic broker access
and early-sale proceeds are not implemented. A new live price feed requires verified
ISIN coverage and access; no subscription or broker connection has been created.

Cost tracking carries the actual native acquisition cost, with daily reporting FX,
and is labeled At Cost in Positions and Carrying Value at Cost in details. It never
inserts a market quote, forecasts a market price or books scheduled coupons. Actual
receipts need only a date and the coupon/principal amounts, without a valuation.
Dated cost events reduce prepaid interest upon coupon reimbursement and reduce cost
and remaining prepaid interest proportionally upon principal repayment. This keeps
realized coupon profit separate from recovery of paid interest and avoids a false
unrealized gain. Historical as-of costs, subsequent months, Undo and JSON backups
retain these events. The cost-only mode is optional in the contract so prior market
records continue to parse and keep their original financial semantics.

Nominal-value enrichment also queries AFT (French nominal fixed-rate debt) and
CNMV (exact-ISIN conventional fixed bond rows with CFI DBFTFB). Values are accepted
only from explicit nominal fields; minimum subscriptions, principal increments,
issue balances and inflation-adjusted principal are not inferred as per-bond units.
These public sites can reject server requests (AFT 403, CNMV 500 during the audit);
reviewed exact-instrument references remain available independently. Brazil's 2037
reference uses the 2007 reopening prospectus with USD 1,000 denominations, rather
than the original 2006 USD 100,000 minimum. France FR0014007L00 uses EUR 1, and
Spain ES0000012B88 EUR 1,000. Other unknown units remain manual.

The bond identification line displays the confirmed issuer (otherwise a formatted
identification name) and one issuer reference link. OpenFIGI attribution remains in
the API result, without a generic homepage link in the form. New-position progress
shows only the remaining required-field count for every asset category.

Positions now uses the title Portfolio, a flat table and two-way header sorting
(no grouping mode). The active facets are Class, Subclass, Type, Currency, Maturity; quick class chips read the same saved allocations generated by Add
position (including crypto). Institution and Strategy facets, columns, search terms
and grouping logic are removed. Old institution/strategy/group query parameters
are ignored, and obsolete sort IDs fall back to Total BRL descending.

New entries need no institution/account selection or institutional catalog payload.
The backend resolves an internal Portfolio/Main container when neither accountId
nor newAccount is supplied. Repeated entries reuse it; Undo tracks newly created
container records. Existing account IDs and legacy payloads remain supported for
historical transactions and backup compatibility; no historical account, balance
or identifier is migrated or erased. The positions read model no longer queries
or emits institution/account names. Editing retains stored strategy values without
exposing a strategy control. Institution names are removed from position detail
and edit surfaces as well.

Manual integration verification: scripts/test-portfolio-container.ts requires a
disposable english099_<hex> schema and a fictitious account. It checks default
container creation/reuse, legacy record preservation, read models and Undo.

The positions table displays Asset, Quantity, Value, Portfolio % (and Maturity on
wide screens), without calculated-field glyphs or separate taxonomy/USD columns.
Value is the full holding in the contract/listing currency. Crypto is valued in
USD while Quantity uses coin units; USD/EUR cash shows its recorded native balance
without repeating money in Quantity. Other native values use that same reporting
month's USD/BRL or EUR/BRL observation; missing FX leaves Value blank, never guesses
a rate. Cost-mode bonds use dated native acquisition cost directly. Totals, shares
and cross-currency Value sorting retain their common BRL basis. No quote or carrying
value is changed by this presentation.

Quantity shows security/coin units only. International-bond nominal balances are
divided by confirmed faceValuePerBond; without that term the count is unknown.
Legacy balance-only Tesouro, fixed-income and pension positions keep no invented
unit count. Classification details remain available under the row's disclosure:
Class and Subclass show saved allocations, Asset Type maps legacy ETF/stock types
to the same market categories used in Add position. Stored taxonomy/backup keys
are unchanged. Cryptocurrency is the English display label for Cripto and crypto.
Currency facets now use the monetary Value currency, rather than BTC/Altcoins units.

Reporting months are now automatic calendar snapshots. Navigating the workspace
ensures the current month exists; the first visit after a month boundary carries
holdings forward without a confirmation dialog or close/open buttons. Legacy
DRAFT/REVIEWED statuses stay in backups and are managed automatically (current
month DRAFT, previous months REVIEWED), but no longer block dated edits.

Add position routes market trades by occurredOn, Brazilian fixed income by appliedOn
and international bonds by settlementDate, irrespective of the selected reporting
month. Entries without a purchase date use today. Missing intervening months are
created; earlier snapshots are not overwritten. Verification tokens remain scoped
to the page where they were issued, independently of the purchase destination.
When historical market observations are absent, the actual execution price is the
known carried observation; a present-day quote is never used as a historical price.
Existing later prices and transactions are preserved while quantity changes carry
forward. Fixed-income contracts recalculate using their dated principal ledger;
bonds retain native cost/valuation semantics and their own currency FX.

Dated adds and background income/bond updates share a per-user portfolio edit lock.
Undo includes the affected later snapshots and refuses to overwrite intervening
changes. Automatically created calendar frames remain, while the financial changes
and unused new entities are restored. The isolated integration script
scripts/test-dated-months.ts verifies routing, missing months, later ledgers/prices,
verification scopes, multi-month Undo and first-day rollover. Additional isolated
checks cover backdated fixed-rate accrual, EUR bond propagation, negative-balance
rollback and backup export/restore.

### Position classification filters

Positions separate Asset Class (saved exposure allocations), Asset Type (product),
Market (listing region), and Currency. Subclass remains in historical allocations
and backups but is no longer a top-level position filter. Product types use stored
contract terms or verified listing metadata; missing product metadata prompts Review Product Type on the holding rather than inventing a product. Cash Account is one product, independent of BRL/USD/EUR. Listing regions do not describe an ETF's underlying exposure, and the user-selected reporting convention assigns accounts to their currency region,
bonds to their issuer country, and cryptocurrencies to Global. Market therefore
represents reporting geography for these holdings, not their trading venue.
Market and Currency always include the supported regions and BRL/USD/EUR, even
when the selected portfolio has no matching holding. The Asset Type filter is deliberately limited to the agreed registration categories:
Stock, REIT/FII, ETF, CDB, LCI, LCA, Bonds, Tesouro Direto, Cash Account,
Pension Plan, Bitcoin, Altcoin, and Stablecoin. All bond families remain stored in
the bond contract but share the Bonds filter. REIT/FII is one filter category;
underlying instrument metadata remains unchanged. Unsupported products do not
appear as options, including through stale URLs or legacy metadata. Brazilian
private-debt registration and its filter share BRAZILIAN_DEBT_PRODUCTS (CDB/LCI/LCA).
Crypto categories follow the saved registration allocation, including Stablecoin
for USDC/USDT; legacy balance holdings explicitly allocated as Stablecoin retain
that product label without rewriting historical quantities or allocations.
Legacy CDB/LCI/LCA identity can be confirmed in Edit position. displayProduct is
retained alongside existing JSON contract fields and included in backups and
Undo; it does not create or alter contractual rates or valuation formulas. A
contracted product cannot be relabeled as a different product.
The Add position form shows the same derived product and listing market alongside
its exposure class. Existing stored taxonomy keys remain unchanged.

Legacy liquidity values are retained for backup compatibility. Maturity facets remain dynamically derived from the held
securities' maturity dates in the selected reporting month; there is no year catalog.

Expanded position rows use the same nativeValue/valueCurrency as the main row,
including weighted allocation amounts. Unit Price is the position's stored monthly
valuation price converted with the reporting month's own FX, not a purchase price
or a live quote. Missing FX never falls back to another currency. Balance-only
holdings show Valuation: Balance; at-cost bonds show Purchase Cost rather than
suggesting a market quote. Detail fields wrap within a full-width grid. Maturity
uses No Maturity Date when absent, and compact English badges when present.
Historical pension positions and saved allocation weights remain unchanged; the
expanded row is a summary, not the complete purchase or contract editor.

Manual allocation splitting is retired from the position editor. Expanded table
rows and the asset page no longer display allocation percentages or composition
panels. Existing allocation rows remain stored for historical totals, income
calculations and backup compatibility. Metadata edits compare the submitted
classification with the saved rows and reject manual changes to classes, weights
or rates; unchanged classifications are never deleted/reinserted. New positions
still receive verified automatic classification. Legacy classification weights
are serialized without the former four-decimal display rounding.
Expanded rows show Unit Price only when a native unit price exists and Quantity
only when a security quantity exists. They have no Valuation placeholder. Maturity
is the date alone, without repeating a relative-date badge, in both table and
asset-page summaries. Portfolio percentage columns and actual return rates remain.

Asset Class is selected only through the colored quick-filter buttons; the duplicate
selector is absent from desktop filters and the mobile sheet. Class-filter state
remains in the URL and participates in clearing/active-count behavior. Each asset
name and its expanded Asset Class field have the same category dot. Legacy mixed
holdings use the largest saved allocation as their visual class, with a stable
alphabetical tie-break; saved allocations and class-filter matching are unchanged.
The Positions header shows the full portfolio total only in USD. The footer shows
visible-position totals in BRL/USD/EUR plus portfolio share and the Positions count.
All conversions use the selected reporting month's FX; missing rates show a dash
rather than substituting another currency or today's rate. EUR is carried with USD
as a reference currency when reporting months are generated.

Current investment lifecycle, optional Brazilian maturity, net-deposit tracking and external withdrawal semantics are documented in [investment lifecycle](investment-lifecycle.md). This supersedes the earlier cash-wallet proposal.

### Account controls

The shared AppShell exposes an accessible profile menu on Overview, Positions, Quotes, asset details and Settings. Account Settings shows the saved name and immutable email and supports Better Auth password changes only. The former account-email plugin is removed; email-changing paths are rejected. Password changes revoke other sessions, and session cookie caching stays disabled. Registration requires a trimmed name (1–100 characters). New passwords require 8–128 characters with uppercase, lowercase, a digit and a symbol; existing password hashes/logins are unchanged. `scripts/test-account-settings.ts` checks these rules only in an isolated `english099_*` schema and never uses real credentials.

Settings hides the import Versions panel without deleting any import records.
The protected legacy `/api/positions/export` endpoint provides a user-scoped CSV snapshot of the latest
positions, including closed positions. It exports dates, account/asset taxonomy,
quantity/allocation, native and reporting-currency prices/costs/gains, price
performance and available market risk statistics. Missing metrics are blank.
The CSV uses ISO dates, decimal-point numbers, UTF-8 BOM, RFC 4180 quoting and
formula-neutralized text. It reuses audited position metrics rather than
recalculating FX. Authentication, cross-site blocking, rate limiting and no-store
headers protect the download. The existing JSON backup API and restore format
remain unchanged for compatibility; the CSV is a positions snapshot, not a
replacement serialization of transaction history or authentication data.

The transaction-history download at `/api/transactions/export` uses the compact
columns `Symbol, Side, Qty, Fill Price, Commission, Closing Time, Currency, Amount`.
`Side` also identifies opening balances, deposits, withdrawals, income, transfers
and modeled maturity events. `Qty` is units; `Amount` is the recorded native-currency
total, including purchase fees or net of sale fees when recorded. Keep this total
for events without a fill or separately known commission; unknown fees stay blank.
Exchange-qualified quote symbols take precedence over bare tickers; assets without
a symbol use their name. `Account` is appended only when exported events span
multiple accounts, preserving legacy account distinctions. Automatic accrual
summary rows are excluded as before. Dated FX, recorded fills and retained source
execution times are preserved; missing historical FX blocks the download.
This deliberately changes the former eleven-column transaction CSV: duplicate
`Type` and `Asset` columns are removed. Consumers must read headers. The CSV is
migration history, not a complete application backup or a guarantee of direct
import into third-party tools. JSON backup v5 remains the full restore contract;
no CSV upload/restore functionality is introduced by this export change.

## Portfolio Distribution

The Overview replaces its separate asset-type strip and allocation bars with a
single Assets / Asset Types / Currency distribution panel. Assets aggregate the
same security across positions; Asset Types use the dominant saved exposure
class (Equities, Fixed Income, Commodities, Cryptocurrency), not an ETF wrapper
label such as Fund. Currency uses the holding denomination (USD/EUR/BRL); crypto
is no longer a separate currency bucket. Legacy BTC/Altcoins denominations retain
their established USD valuation. No sectors or inferred fund look-through is added.

The donut and adjacent table share rows, colors, shares and USD holding values.
Grouped unrealized gains reuse the existing acquisition-FX / average-cost engine
in the common EUR accounting reference, then convert to USD consistently with
the summary. Missing acquisition data remains unavailable, not zero. Hover or
keyboard focus highlights the same row and slice and shows value and allocation
in a neutral callout. The section is based on the selected reporting month.

## Calendar rollover and period cards

Reporting months continue to be generated automatically on server entry; no
successful rollover notification or confirmation is shown. The month timeline
follows the current calendar on a new browser-tab session and across a calendar
boundary, clearing an obsolete month query once the server has generated the new
month. An explicitly chosen historical month remains available within that
calendar session. Unsaved edits defer automatic navigation without prompting.

All six Overview cards share equal-height grid rows. Wide desktops (1440px and
above) show six columns, intermediate widths (900px and above) show three, and
smaller widths show two or one. Only the summary can expand beyond the existing
page width, leaving chart and distribution dimensions unchanged. Monetary period results subtract
net external funding from the change in EUR portfolio valuation and display its
current USD equivalent; percentages link daily TWR within the same window. A
12-month result requires a recorded baseline, and absent coverage is not zero.

## Overview analysis and reference settings

Risk-Free Rate is a per-user annual percentage (initially 2%) saved independently
of authentication credentials. Settings mutations authenticate and rate-limit the
user, validate 0–100% with two decimals, and invalidate Overview and Settings.
Sharpe and Sortino use completed monthly TWR observations, annual reference / 12,
population volatility and downside deviation respectively; these are monthly
ratios, not annualized ratios. Beta uses aligned monthly covariance / benchmark
variance. Missing observations and zero denominators remain unavailable.

Portfolio Profitability compares monthly EUR-reference TWR with S&P 500 Total
Return in the same reference currency. TTM means trailing twelve months. Profit
subtracts net dated funding from NAV and converts monetary profit using dated FX;
realized history reuses the existing fee/average-cost engine. Holdings Performance
shows total result including commissions and optionally fully sold holdings.

The strategy, target-allocation, tolerance and rebalancing application paths are
retired. Legacy database fields and backup tables remain for restore compatibility;
no default target plans are generated and new strategy input is rejected. Actual
asset classification and portfolio distribution remain independent of targets.

Overview issuer icons are resolved from registered asset identity, with locally
served vector brand images for verified issuers and a Tesouro Direto icon. Stock logos may
use the public FMP image endpoint; unverified or failed images fall back to initials.
No portfolio balances or transaction data are sent to image providers.
Profitability uses one axis category per colored bar, so the full plot height
selects the nearest bar without replacing the underlying rectangle. Profit legend buttons can isolate
realized P&L to inspect commissions on its natural scale; numeric history is unchanged.

The Overview market strip contains USD/BRL, EUR/BRL, BTC/USD, Selic, SPX and SXXP.
SPX is the S&P 500 price index (^GSPC); SXXP is STOXX Europe 600 price EUR (^STOXX),
independent of the total-return benchmark used by performance charts. Public index
snapshots are requested server-side and shared for five minutes. Currency changes
use the latest two dated database observations, and Selic uses the last two policy
rate settings. Missing comparisons remain unavailable rather than appearing as 0%.


### Holdings table analytics

Positions has Position, Price, Performance and Risk views. The row identity, native currency and expandable details remain shared. Position columns are optional; the other views have fixed column sets. Display Sold also retrieves historical, fully redeemed account/asset holdings without recreating positions or cash.

`get-holdings-analytics` is read-only. It reuses the native transaction ledger and average-cost gain engine. Fees remain realized costs. Invested is remaining principal, average price is remaining principal per unit, Total Gain % is investment TWR and Annualized Yield is dated XIRR. Daily gain removes same-day funding and redemption flows. Missing or inconsistent transaction histories are unavailable.

Public Yahoo listing history supplies price changes, listing-session volume, average volume over ten preceding sessions and market capitalization when supplied. Performance is listing-price return, independent of purchases. Beta uses completed monthly observations against the S&P 500 price index expressed in the same currency (1/3/5 years); incomplete horizons are unavailable. Risk volatility follows TradingView's published range methodology: daily true range / low; weekly and monthly mean daily (high-low) / low over 7/30 calendar days. Reference: https://www.tradingview.com/support/solutions/43000635876-how-is-volatility-calculated-in-the-screener/ . Provider failures and unsupported fields stay null. Public requests include symbols only and have bounded five-minute caches; no portfolio data is transmitted or rewritten.


Holding market capitalization falls back to CoinGecko's public, currency-specific capitalization field for recognized cryptocurrencies, cached for five minutes. It is never calculated from an assumed supply, and historical views do not display current capitalization. Large volume/capitalization values use K/M/B/T display notation; underlying sorting values remain numeric. Asset-page gain cards use Total Gain (including realized results and fees), Monthly Change, Allocation, Value and Average Price labels. Their existing return formulas are unchanged.

### Bond purchase corrections and transaction presentation

Transaction panels always show all dates; notes are hidden from the UI but retained
as internal compatibility metadata for dated FX, commissions and accrued interest.
Bond acquisitions expose a dedicated correction form; quantity is entered in bond
units and converted to nominal principal. Cost per bond in the transaction table
includes purchase interest and fees. Corrections update the contract and monthly
holdings atomically under the existing user-scoped edit lock and undo snapshots.
Changing the acquisition to another reporting month is rejected; dated cash receipts
remain protected from generic transaction edits. Real Preview holdings are never
used as disposable test fixtures.

Deleting a bond acquisition from Transactions removes that account's lot holdings
across reporting months under the linked-month undo snapshot. Dependent manual
receipts, additional trades and linked movements block removal; a derived maturity
exit may be removed with the acquisition. The asset catalog record is retained.

Bond coupon schedules are informational only. The receipt-entry UI and receipt
mutation path have been removed; the valuation action accepts dated market values
only and rejects unknown receipt fields. Existing historical receipt metadata is
read for backup compatibility and is never erased by this change. Scheduled
coupons never create transactions, cash, additional units or automatic gains.

Historical bond creation reuses stored daily FIAT observations on or up to seven days before the requested date before consulting ECB. It retains the observation date and never substitutes current FX for historical cost. USD acquisition requests are shared rather than duplicated. Missing provider data produces an actionable save error. Undo snapshots for later months are read in batches; non-auto-income holdings skip CDI valuation and redundant reloads during carry-forward. `scripts/test-bond-save.ts` verifies the June 2025 US61690D6W39 purchase through the current month in a disposable schema with the FX provider disabled.

Overview daily performance values international bonds from their stored contract and valuation mode instead of requiring a market ticker. Cost-only bonds retain the recorded purchase cost, converted using each day's dated FX, without adding scheduled coupons. Missing actual quotations for market-mode bonds remain unavailable. A bond acquisition's saved total is its new capital basis for daily gain calculations, so entering a historical purchase cannot create a false return.

Overview summary cards are ordered Portfolio Value, Unrealized Gain, Realized Gain
and Total Gain. The daily result is part of Unrealized Gain. Portfolio Change's
Value range selectors show monetary investment profit in USD, excluding external
funding; Performance selectors show EUR-reference TWR. Its 1M range spans exactly
30 trailing days. Bond labels in the distribution and active holdings performance
use issuer and maturity year, adding the maturity month for issuer/year collisions.
Stored asset names, identifiers, transactions and valuation rules are unchanged.

New Tesouro Direto purchases ask for Total Invested (BRL) and security quantity.
The server derives the unit acquisition price to eight decimal places while keeping
the exact entered total as the principal. Legacy price-based purchases remain
compatible; current market valuation continues to use quantity and official quotes.

Loading shells expose only Overview and Positions; Settings remains in the account
menu. Tesouro's provider symbol stays internal in holding subtitles, headings and
quantity labels. Asset details retain the security name and final maturity date.

Authenticated quote checks may load due Tesouro history for owned symbols, retaining
the normal history retry limits and shared refresh lock. Treasury backfills save all
observed daily prices, not just month-end prices, so purchases on intermediate days
have real valuation boundaries for portfolio TWR. Explicit manual valuations remain
respected; provisional CARRIED quotes yield to an actual official monthly quote.
Missing history remains unavailable until provider data arrives, never interpolated.

### USD reporting and open gain composition

Whole-portfolio gains and flows use historical USD conversion. The reporting
resolver uses the recorded broker conversion when supplied, then the saved ECB
reference for newer trades. For older trades it looks for a common observation
date and provider across the EUR/BRL and USD/BRL legs. The lookback is at most
seven calendar days and excludes future dates. USD-native trades require no
economic FX conversion into USD. The transaction editor can record a broker
USD conversion for supported EUR and BRL trades without changing their stored
price, quantity, fee or amount. Both the original reference and subsequent
broker entries are retained in the existing transaction metadata.

The USD gain engine capitalizes acquisition fees and continues to use average
cost by asset and account. Partial sales reduce the open cost and each lot's
remaining quantity by the same fraction. Open gain attribution uses that
quantity, acquisition price, historical USD conversion and the current
valuation. Price/FX interaction belongs to FX. Costs and adjustments reconcile
the remaining components to the same open gain. Closed positions have no open
gain composition. The underlying trade basis and valuation must be available
in the same native currency for attribution.

Portfolio annualized yield uses dated XIRR. The solver groups same-day flows
and checks for multiple roots, including roots close together. Ambiguous,
insufficient and unresolved series carry a distinct unavailable status.

The Positions table reports unrealized and total monetary gains in USD from
the same account-level replay as the Overview and open gain composition.
Execution prices, quantities and the native valuation keep their listing
currency. The composition rounds price and FX to cents, with any display
rounding difference included in the costs and adjustments component.

Settings supports backup export. Backup restoration is available through the maintenance CLI.

In Holdings, Brazilian fixed-income daily gain uses the last recorded gross
accrual day in BRL. The accrual engine replays dated movements and verified
rates. The table publishes the daily result only if the replay matches the
position balance. Instruments without market prices retain unavailable market
metrics, and the daily accrual date is shown on hover.

Overview replays supported Brazilian bank fixed-income contracts with the same
accrual engine used to value their positions. The daily series uses recorded
movements and accrues through the last recorded fixing. Daily USD balances feed
the existing flow-adjusted return, profit charts and reporting-month markers.


### Navigation speed and phone layouts

Server rendering deduplicates portfolio months, ledger, overview and performance
reads within the current React request. Navigation prefetches the other main tab.
Public listing history is shared for five minutes across server instances, and
public Treasury inception observations for one hour. These caches contain no
portfolio balances, transactions or account identifiers. Private reads remain
request-scoped. Client analytics reuse derived series when only display controls change.

Below 640px, holdings, distribution, transaction, month-history, Treasury redemption
and quote tables use labeled records that fit the viewport. Holdings retain
sorting, selected columns, filters and expansion controls. Desktop table layouts
continue at their existing breakpoint. The position form keeps its current mobile dialog.

While the application is visible, opening checks are eligible every minute.
Market quotes remain due every five minutes. Daily reference FX, CDI/inflation
observations and the Selic target are rechecked every fifteen minutes. Publication
dates and provider failure backoff remain authoritative. A separate verified
scheduler is still required for unattended updates while the application is closed.

Treasury provider outages retain previously parsed official CSV observations for up to
24 hours after a successful download, preserving each observation date and the existing
seven-day quote freshness limit. Access refusals and rate limits skip the immediate
live retry and use the official CSV fallback. A cold instance with no valid cached
response still reports failure and preserves the stored quote; no price is invented.

Portfolio Distribution exposes Assets, Asset Classes, Product Types and Currency.
All four views aggregate the same active holdings and USD gains. Product Types uses
Positions' product resolver, including ETC separately from ETF; Asset Classes keeps
the existing dominant allocation classification. Positions' product dropdown is
labelled Product Type, while the colored quick filters remain asset-class filters.

Holdings Performance omits unavailable/rounded-zero results in the selected display
unit, uses one labelled magnitude scale for gains and losses, and exposes the asset
name, total return percentage, total gain in USD and current holding value in USD
on hover, keyboard focus or touch. The current value uses the distribution's
existing active valuation (fully sold holdings have zero remaining value).
Portfolio Change identifies its Performance view as TWR without the explanatory
paragraph beneath its Value view. Financial calculations are unchanged.

The Analysis route (/analysis) contains Portfolio Profitability, Profit, Risks and
Holdings Performance in their existing order. Overview ends with Distribution and
Daily Gainers / Daily Losers. The main navigation preserves the reporting month
across Overview, Positions and Analysis. Daily panels reuse Positions' daily metrics,
convert native daily amounts using the current holding's USD valuation ratio, and
aggregate positions of the same asset with a weighted daily opening denominator.
Unavailable metrics suppress the whole affected asset rather than a partial total.
Daily panels show USD amounts, not a separate FX-attribution return, and share the
bar grid, absolute/percentage settings and accessible detail tooltip with Analysis.

Display names use Treasury security name + year instead of a full date in titles.
Existing Renda+/Educa+ income-start years remain unchanged. CDB/LCI/LCA chart
labels add the maturity year, while Positions keeps its shorter product title.
Chart details expose the separate maturity date as DD/MM/YYYY; generated purchase
and ISO-date suffixes are not shown in tooltip titles. Navigation order is
Overview, Analysis, Positions. These are presentation changes, with no saved name,
date, valuation or contract changes.

Daily and Analysis performance tooltips put the full maturity date beside the
security name in their heading, replacing the repeated maturity year. The body
contains only the three existing gain/return/value metrics. Chart row labels keep
the short year form; saved names and dates are unchanged.

## Sold-out quote lifecycle

Live quote sync selects positive-quantity positions from each user's latest month.
A zero-quantity position does not keep a symbol in the live refresh set. A shared
symbol continues to refresh if another active holding/user still requires it; a
repurchase restores eligibility automatically. USD/EUR reporting rates and BTC (used by the Overview strip) remain.
The current month's Quotes list likewise includes active holdings and reporting
FX rather than all stored symbols. Historical months keep their stored quotes.
No positions, sales, realized gains, historical prices, registry entries or audit
records are deleted when an asset leaves the live refresh set. Overview market
benchmarks/rates use their existing independent sources and are unchanged.

Quotes display clean listing tickers without exchange suffixes and use Positions'
Treasury naming rules, leaving provider identifiers and stored asset names intact.
USD/EUR both display BRL per one unit of foreign currency. Quote Date identifies
the price's effective date; Last Update identifies retrieval time and provider.
A recent retrieval does not imply the provider published a newer price.

Positions Performance uses native-currency price changes for quoted securities.
One observation reused at both endpoints is unavailable, not a measured zero;
a genuine zero requires distinct dates. Contractual Brazilian fixed income uses
a normalized gross BRL accrual series from the existing rate/day-count engine,
without deposits or withdrawals. Periods before investment, missing CDI/IPCA
observations or unverified coverage remain unavailable. Tooltips distinguish this
contractual accrual from market-price performance, taxes and USD portfolio gains.

## Free-tier compute budget

Visible browser tabs check for due quote updates every five minutes, matching the
existing minimum market-provider refresh cadence. Opening checks and background
schedules remain enabled; hidden tabs do not poll. Provider TTLs and history are
unchanged. Portfolio performance uses request-local indexed dated-price/FX lookups
with the same seven-day freshness rule, avoiding repeated linear history scans.
No private valuation cache is shared across users.

Positions has no inline row expansion on phones or desktop. Selecting a holding opens
its asset detail page. Asset Class is an optional Position column using the same display resolver as
filters and the former details. Product Type, Market and Currency stay in the subtitle.
Quantity, Value, Maturity Date and Last Price retain their existing column definitions;
no separate Unit Price column is introduced.

### Position table currency

Only Position offers USD (default per page load) and Asset Currency. Its money
columns, cost-return percentages, daily result, Total Gain % and XIRR use the selected
currency together. Price, Performance and Risk retain native market semantics.
Position Total Gain % divides total realized plus unrealized P&L by all acquisition
costs in the selected currency, including purchases of subsequently closed lots.
Portfolio-level TWR charts and other return calculations remain unchanged.
Native P&L reuses the canonical average-cost ledger, exact recorded trade amounts,
fees, coupon cost recovery and custody-transfer handling. USD costs use dated trade
FX, never current FX applied to old cost. Average prices retain unrounded remaining
cost. Dated USD valuation series require matching same-day/provider FX legs, with
the existing seven-day limit. Missing coverage is unavailable, not filled from
today's rate. Contract balances reuse verified accrual replay and must reconcile
to the recorded terminal balance. Daily results compare the latest two available
valuations and include distributions and dated movements in the selected currency.
Changing display currency is read-only. Asset Class remains optional; Product Type,
Market, Currency and Exchange are not optional Position columns.

Position column selection is stored in the authenticated user's `position_columns`
preference. Null uses the seven default columns; an empty array is a deliberate
choice. Only validated column IDs can be saved. The mutation derives the user ID
from the server session and accepts no target account ID. Saves are serialized to
avoid rapid clicks being persisted out of order; failures expose a retry control.

### Account reporting currency (USD, EUR, BRL)

The account's `reporting_currency` preference defaults to USD and accepts only USD,
EUR and BRL, enforced by validation and a database constraint. Settings saves only
against the authenticated session's user ID and invalidates the root layout so
previously visited pages cannot retain an earlier reporting currency. Preference
reads are request-local, never shared between accounts. No investment records,
quantities, stored BRL ledger amounts or execution notes change when saving it.

The selected reference replaces the earlier USD-only portfolio presentation in
Overview, Analysis, return timelines and Position. Valuations use the selected
month/current reference; acquisition basis, fees, sale proceeds and distributions
use dated execution/reference FX. TWR, XIRR, daily gain and portfolio risk are
recomputed from converted observations and flows; percentages are not converted
at today's rate. S&P benchmark observations use the same reporting currency before
returns or risk are computed. Cross-rate legs require a common date/provider;
missing, future and more-than-seven-day-old daily FX remain unavailable. A BRL
reference uses a unit divisor, without requiring an unrelated foreign FX leg.

Position retains Asset Currency alongside the selected account reference label.
Its monetary columns and their percentages share one reference. Price,
Performance and instrument Risk retain native listing semantics. Public market
quotes and native asset detail histories keep their explicit instrument currencies.
Asset detail identifies its native currency separately from Gain Breakdown, whose
price effect, FX effect and costs use the selected account reporting currency.
For a native/reference identity, the economic FX effect is zero; rounded components
reconcile to the same open gain at cent precision. Legacy `*Usd` gain fields and the
internal Position `USD` projection key carry the explicit caller-selected reference;
raw Overview history retains genuine totalUsd/totalEur/totalBrl fields and adds a
separate selected-reference chart projection to avoid double conversion.

Risk-Free Rate remains the user's configured annual reference; selecting another
currency does not silently replace it with a central-bank rate. Backup version 5
portfolio tables are unchanged; account preferences remain outside that contract.

`audit-reporting-currency.ts` is opt-in, read-only and requires AUDIT_USER_EMAIL. It
reconciles each reference's valuation/distribution, per-holding cost percentages,
native identity and available open gain composition. Financial output is written
only when a private AUDIT_OUTPUT path is explicitly supplied. Settings migration
and account isolation fixtures run only in a disposable `currency_*` schema.

Validation for this change: 344 unit tests, type/lint checks and an optimized
build; read-only reconciliation of 20 real Preview holdings and 937 portfolio
observations per currency; disposable-schema migration defaults/constraint tests;
browser verification of saved EUR after reload/navigation, BRL Overview and gain
composition, a 440px phone viewport, and a second account retaining USD. Gain
composition's block details use a block container in the shared metric card to
avoid invalid nested paragraph markup and hydration errors.

### Local opening checks and stable month markers

The opening-check client allows the route's full 300-second execution budget plus
10 seconds of transport time. Treasury history and reporting-month rollover can
outlast the former 60-second client deadline. Only one opening request is active
at a time; the existing five-minute cadence is unchanged. The header indicates an
active check, genuine failures retain an error notice and the previous valuations,
and a later successful response closes the obsolete unreachable notice. No error
is converted into a successful quote or a fabricated price.

Month return colors retain the most recently loaded snapshot while streamed header
content is pending on route navigation. This is bounded tab memory, keyed by the
authenticated account and reporting currency, with no server-shared private cache
or local-storage persistence. Explicit null/zero returns replace old markers when
new data arrives. Tooltips use the selected reporting currency. An unavailable
performance read does not overwrite loaded colors with an empty provisional map.

Validation: 348 unit tests, lint/type checks and an optimized build passed. Local
browser checks retained 31 colored month markers across Settings → Quotes → Account
Settings without render errors. The recorded quote run at 12:10 UTC on 2 December
completed successfully in 51.57 seconds; other opening steps add to request time.
Changes are running locally; no deployment or production migration was performed.

### Static Cash and daily accrual validation (2026-12-02)

Cash creation reuses the compatible BRL/USD/EUR balance kinds and Cash Account
product. New allocations use the Cash subclass without an interest indexer.
Acquisition cost uses balance-date FX; monthly valuations retain native units and
use reporting-period FX. This does not create funding transfers or debit other
holdings. Existing interest-bearing legacy cash remains compatible.

Position daily currency completeness compares recorded transactions, excluding
synthetic `auto-` month-end accrual summaries. Those summaries are valuations,
not missing externally funded transactions. Missing real transactions or FX
still leave the metric unavailable. Read-only reconciliation verified all ten
current CDBs in USD/EUR/BRL and matched native daily contractual accrual within
one cent. Their balances also matched full contract replay at cents precision.

Validation: 352 unit tests, targeted lint, type checking and local production
build passed. An isolated-schema integration test created all three Cash kinds,
checked dated transactions, native amounts, classification, no auto-accrual and
separate-user holdings; its disposable schema was removed. Local browser review
confirmed the Cash form and restored CDB daily columns without saving test
holdings in the real portfolio. No production or Vercel release was performed.

### Portfolio benchmark and return tables (3 December 2026)

Portfolio Change, Portfolio Profitability, portfolio risk comparisons and the new
Trailing Returns / Monthly Returns tables share S&P 500 Total Return (^SP500TR),
displayed consistently as S&P 500 TR. This is the total-return index, including
reinvested constituent dividends, not the SPX price-only index or SPY ETF. The
separate market quote strip remains explicitly a price-index reference.

Analysis adds Trailing Returns and Monthly Returns after Holdings Performance.
Both reuse the existing reporting-currency TWR observations and converted public
benchmark; they do not add periodic requests or database writes. Portfolio
income counts when recorded in the ledger or included in fund NAV; missing
cash dividends are not inferred. Deposits/withdrawals are external flows, not
returns. Paid income is retained through the existing TWR cash-flow convention.

Trailing ranges are one day, seven days, thirty days, three calendar months,
MTD/QTD/YTD, one calendar year and three/five/ten-year CAGR. Full trailing spans
require portfolio coverage; calendar-to-date periods can start at inception,
with the benchmark starting at the same boundary. Multi-year CAGR uses the full
requested duration; a younger portfolio is not silently annualized as that span.
USD benchmark history remains available before portfolio inception when the
public source covers it. Converted reference histories require dated FX coverage;
missing coverage stays unavailable rather than substituting current FX.

Monthly and annual views offer Portfolio, Benchmark and Vs. Benchmark. Annual
returns compound each recorded month's return; current and inception periods may
be partial. Excess returns are arithmetic percentage-point differences of the
underlying monthly/annual returns, never a compound of monthly differences.
Negative/positive cells use existing semantic colors; unavailable values are
em dashes. Tables scroll within their panels on phones, with a pinned first
column and accessible group controls.

## Quantitative comparison — 3 December 2026

Analysis ends with twelve quantitative metrics, after Monthly Returns. The table
uses paired, contiguous, completed calendar months in the account reporting
currency and the same ^SP500TR benchmark as the charts. Periods are 1Y, 3Y, 5Y,
10Y and All; fixed windows require all requested months. Partial first/current
months are excluded. Both columns use identical dates; no new quote requests or
private financial caches are introduced.

Annualized return compounds monthly TWR and raises wealth to 12/n. Volatility is
sample monthly standard deviation times sqrt(12). Correlation and beta use paired
monthly covariance. Jensen alpha is 12 times mean monthly CAPM residual, using
the equivalent monthly rate compounded from the configured effective annual rate. Active Return is the
difference of annualized geometric returns, displayed with the same percent-sign
convention as Vs. Benchmark. Capture ratios divide annualized geometric returns
from only positive/negative benchmark months. Positive Months counts strictly
positive completed months. Maximum drawdown uses daily flow-adjusted TWR wealth
and daily index levels over those same complete-month boundaries; it includes
intramonth losses. Invalid or unavailable data and undefined denominators yield
null, never an estimated zero.

Sharpe and Sortino in Risks and the new table share annualized ratios: monthly
mean excess return divided by sample standard deviation (Sharpe) or root mean
squared shortfall below the monthly risk-free rate (Sortino), times sqrt(12).
This corrects the former monthly-scale display. Conventional sqrt-time scaling
assumes uncorrelated monthly returns; these are historical estimates, not forecasts.
The configured risk-free assumption is unchanged when switching currency.

Help buttons reuse the Base UI tooltip primitive, with hover, focus and touch
activation, Escape/outside dismissal and portaled positioning to avoid clipping
inside a scrolling table. The Overview selector reads Performance; its legend
continues identifying Portfolio · TWR.

Formula references: NBIM's GIPS manual (Sharpe and Jensen alpha),
https://www.nbim.no/contentassets/98750345a7e641558d820573c52e4a8e/2020-gips-manual-in-english.pdf
and the Morningstar capture definitions published by fi360,
https://fi360.zendesk.com/hc/en-us/articles/115006033227-Data-Points-for-Investment-Research-and-Morningstar-Definitions

## Daily drawdown and portable export — 3 December 2026

Analysis adds a daily TWR drawdown chart after Quantitative Metrics, in the
selected reporting currency and against the same historically converted S&P 500
total-return series. YTD/1Y/3Y/5Y/All controls reset the high-water mark to the
window baseline; shorter available histories are not extrapolated. Portfolio
flows do not create drawdown peaks. Benchmark closes carry at most seven days,
never from a future date; missing history produces gaps, not zeros. Daily
sampling preserves intramonth losses without a second frequency selector.

Data Backup now exports recorded transaction history using TradingView's six
leading columns plus Currency, Type, Amount, Asset and Account. Export uses only
user-scoped stored events and dated acquisition FX, never current FX. Canonical
trade notes recover exact native fills and commissions only when they reconcile
with stored ledger values. Unrecorded commissions remain blank. Cash, opening
balances, income and internal transfers retain distinct types; generated accrual
summaries are not invented executions. Source timestamps are preserved when
recorded; otherwise only the recorded date is exported. Older snapshot/JSON APIs
stay protected and unchanged, but are no longer the Settings download.

Quote persistence retries bounded transient database failures without refetching
providers. A completed run is detected inside the transaction before replay;
failure recording also protects an already committed successful run. Constraint
errors are not retried. Server diagnostics log stage/run/code without credentials
or private payloads. Normal five-minute visible-page checks remain unchanged.

## Risk vs. Return and Volatility (4 December 2026)

The scatter chart directly reuses Quantitative Metrics' paired completed monthly
CAGR and annualized sample standard deviation for the selected 1Y/3Y/5Y/10Y/All
window. It receives the same reporting-currency TWR observations and converted
S&P 500 total-return benchmark. Annual risk-free assumptions do not change these
two metrics. Point tooltips open on click, including touch.

Volatility is the sample standard deviation of percentage monthly returns times
sqrt(12), matching Quantitative Metrics. The chart uses rolling 12 completed
calendar months and plots each month-end. The table shows YTD, 12M, 24M and All.
Partial current months are excluded; fewer than two observations, missing paired
returns or missing calendar months produce null, never zero or skipped intervals.
12M/24M require a full window. Values are annualized even for YTD. This avoids
mixing daily volatility annualization with the existing monthly statistics.

Four focused tests passed, including independently known sample variance,
calendar windows, missing-data behavior and scale consistency. Read-only replay
of the existing private USD/EUR/BRL audit passed: all-period volatility matches
Quantitative Metrics, and the final rolling point matches the 12M table cell in
each currency (19 rolling points per currency). The replay does not refresh quotes
or alter stored user data.

Local browser validation passed: All/1Y scatter period changes, click tooltip with
both annualized values, Chart/Table switching, and no document horizontal overflow
at 440px or 390px. The volatility table fit within 356px at the 440px viewport.
The viewport override was reset after testing. Full unit suite: 388 passed.

## Analysis chart revision (4 December 2026)

This supersedes the earlier rolling-monthly volatility chart/table UI. Volatility
now uses daily percentage TWR wealth changes sampled on actual S&P 500 sessions,
with both series converted by the existing historical reporting-currency pipeline.
Weekend portfolio movements are accumulated into the next common market session,
not dropped or counted as extra market observations. The line uses 21 session
returns and annualizes sample standard deviation by sqrt(252). Date controls
filter the output, not the lookback window. The table uses daily sample volatility
for YTD/12M/24M/All, also annualized by sqrt(252); it is not the final rolling line
value. Quantitative Metrics and Risk vs. Return continue to use completed monthly
statistics, so their standard deviation is not claimed to equal daily volatility.
No claim is made that the third-party screenshot uses precisely this lookback.

Shared visible controls are YTD/1Y/3Y/5Y/10Y/All for Quantitative Metrics, Drawdown,
Risk vs. Return and the volatility line. Quantitative YTD uses completed months
in the displayed year and requires at least two. Longer quantitative periods
require their full stated history. Profit and Profitability controls are unchanged.
Brief chart help is available on hover, keyboard focus or touch. Scatter tooltip
uses transient hover behavior with no cursor/crosshair or click-pinned selection.
Denser numeric-axis ticks provide more grid lines on volatility and the scatter.

Read-only replay of 646 paired sessions per currency independently verified each
of 626 rolling points and all-period sample variance in USD/EUR/BRL. Six period
windows and missing-data behavior passed. Unit tests cover the known daily
variance, 21-session window, weekend compounding, funding removal and YTD month
selection. Browser checks verified six controls, short help, no scatter crosshair,
Chart/Table switching and no horizontal document overflow at a 390px viewport.
Full final unit suite: 391 passed. Local compilation and changed-file lint passed.

## Standardized chart/table controls (4 December 2026)

Drawdown, Risk vs. Return and Volatility now share one responsive header: title,
help and Chart/Table on the left; the bordered six-period group on the right in
Chart mode only. Each view retains its chart period when toggling. Tables compare
YTD/1Y/3Y/5Y/10Y/All side by side on desktop and stack the same data by period on
mobile, avoiding hidden horizontal columns.

Drawdown table uses the minimum daily drawdown of the exact chart points in each
window; any unknown segment yields a dash. As with the existing chart, windows
longer than recorded portfolio history use the available recorded history.
Risk/Return table directly reuses Quantitative Metrics for each period, with
separate annualized return and monthly-sample risk rows per series. Volatility
table now uses the same six calendar labels rather than YTD/12M/24M/All, with
annualized daily sample volatility and a dash for insufficient full-period history.
Chart volatility remains rolling 21 trading sessions; calendar buttons affect
the displayed date range, not its fixed lookback. No existing underlying TWR,
reporting-currency or quote rules were changed.

393 unit tests passed. Read-only replay verified the new six-period volatility
cells and drawdown minima against their plotted points in USD, EUR and BRL.
Browser verification passed for all three view toggles, hidden period controls in
Table mode, six matching table headings, and the left title/view switch versus
right period alignment at desktop width. Drawdown and risk tables had no document
horizontal overflow at 390px. Temporary viewport override was reset and all panels
were returned to Chart mode.

## Uniform insufficient-history behavior (4 December 2026)

This supersedes Drawdown's earlier fallback to the available shorter history.
For a stated YTD/1Y/3Y/5Y/10Y window, Drawdown now requires its recorded inception
baseline at or before the window boundary. Otherwise the chart is empty with an
insufficient-history message and its table cells are null/dashes, including the
paired benchmark. All still uses the available recorded history. Volatility date
windows now follow the same full-history requirement in chart mode as in its table.
Risk/Return retains its completed-month availability rules. No unavailable long
period is populated by copying All. Equal results for two available windows are
valid when both contain the same worst drawdown.

394 unit tests passed, including unavailable 3Y/5Y/10Y versus available YTD/1Y/All.
The six-period multi-currency replay passed in USD/EUR/BRL.
Local browser confirmed that Drawdown 3Y/5Y/10Y table cells are dashes for both
series, All retains its recorded maximum, and selecting 5Y displays the
insufficient-history message. The view was returned to All after verification.

## International fixed-income navigation (4 December 2026)

The Add Position presentation now groups all debt under Fixed Income, followed by
Country and Fixed Income Type. Brazil offers Government Bonds (the existing
Tesouro Direto flow), Bank Deposits (existing CDB/LCI/LCA contracts), and Bonds &
Other Debt. United States offers U.S. Treasuries and Bonds & Other Debt. Ireland,
Germany, France and Other use the existing international sovereign/bond entry;
no unimplemented bank-deposit engine is advertised outside Brazil. Stocks,
crypto, cash and Savings are unchanged. Existing asset kinds, classification,
contracts, historical data, ownership and performance formulas are not migrated.

Government entry seeds only country/family and known denomination currency, not
coupon rates, dates, face amounts, quantities or purchase prices. U.S. Treasury
identity rejects corporate/non-Treasury CUSIPs; official instrument-term lookup
still uses the existing Treasury adapter. Corporate/other debt retains the full
existing family selector. Changing country resets the product/entry selection.

Live verification of the official Fiscal Data auctions_query endpoint succeeded
for CUSIP 91282CJE2. It supplies reference terms, not current market valuation.
The public FedInvest historical page was also checked for 3 December 2026 using
its normal anonymous form/session. Its table explicitly states: "These prices
apply only to market-based Treasury special securities." It is not enabled as a
retail Treasury quote provider. No auction prices, special-program prices or
estimated yield-curve prices are presented as verified current retail prices.
U.S. Treasury form explicitly discloses purchase-cost tracking until a suitable
market-data feed is validated. Existing bonds remain cost-based as requested.
Automatic mark-to-market, security catalog selection, accrued-interest/dirty-price
handling and TIPS/FRN-specific pricing remain pending, rather than silently
claiming coverage from the auction reference API.

Sources: https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/
https://www.treasurydirect.gov/marketable-securities/
https://www.treasurydirect.gov/GA-FI/FedInvest/selectSecurityPriceDate

396 unit tests passed, including country defaults and Treasury identifier checks.
The existing Treasury E2E scenario's navigation was updated for the new hierarchy.
Local browser checks confirmed Brazil -> Government Bonds opens the unchanged
Tesouro Direto picker; Brazil -> Bank Deposits exposes CDB/LCI/LCA; United States
exposes U.S. Treasuries and other bonds, without unsupported bank deposit types.
The U.S. Treasury form successfully fetched official terms for public test CUSIP
91282CJE2 (fixed coupon, 5%, semiannual, official maturity), with the issuer source
link visible. This historical sample was not saved as a position. Country switching
reset the previous entry. All browser-only checks were cancelled without saving
or changing user holdings. Local build/typecheck and changed-file lint passed.

## Simplified fixed-income regions and labels (4 December 2026)

Navigation is now limited to Brazil, United States and Europe. Brazil has exactly
Tesouro Direto (Government Bonds) and Bank Deposits (CDB, LCI & LCA). United States
has U.S. Treasuries (Government Bonds) and Bonds (Corporate, Agency & Municipal).
Europe has Bonds (Government & Corporate Bonds). Root Fixed Income hint is the
short title-case Bonds & Bank Deposits. The visible location label is Country /
Region. No Other option or individual European countries are listed at this step.

Europe is a navigation region, never the saved issuer country. European bond entry
starts with issuerCountry empty and accepts the true country from reference lookup
or user entry. Its sovereign and corporate families remain available. The U.S.
generic Bonds route excludes Sovereign and directs Treasury instruments to U.S.
Treasuries, avoiding duplicate government categories. Existing persisted assets
and contracts are unchanged. The U.S. Treasury form continues to state that market
prices are not connected; reference lookup alone is not represented as market data.
397 unit tests passed, including exact region/product labels and no Europe issuer
country prefill. Treasury E2E navigation was updated to the restored Tesouro Direto
label. Automatic U.S. Treasury market pricing is still an active separate request,
not completed by this navigation change.

## Official free U.S. Treasury price-reference connection (4 December 2026)

The authenticated GET /api/quotes/us-treasury-prices endpoint now reads the public
FedInvest daily table. Its dated SELL bid reference per USD 100 face is exposed as
informational data, with exact CUSIP, security type, coupon, maturity and quote date.
It is not represented as an auction execution price, executable broker quote,
yield or guaranteed closing price. Official TFM Appendix 1 explains the mirrored
market-based special-security bid methodology. The program-specific qualification
remains relevant: this does not assert that every retail execution equals the feed.

U.S. Treasury entry has a searchable official security selector and a visible
reference bid, date and source. Existing reference-term lookup supplies coupon and
maturity details. Purchase values are never populated from public quotes. The UI
explicitly states Purchase Cost portfolio valuation and informational reference
prices. Automatic mark-to-market is not enabled by merely displaying the price.
Full nominal/coupon/TIPS/FRN valuation, accrued interest and coupon receipts must be
integrated and independently reconciled before changing portfolio values.

One shared process cache lasts five minutes. Requests are bounded by timeout and
streamed byte limits. Before today's publication, the normal anonymous official
historical form is used with its own public CSRF token and session cookie; only
its offered date within seven days is accepted. A form redirect can only lead to
the fixed same-origin securityPriceDetail path. No private credentials or holdings
are sent and no tokens/cookies are logged. Parser checks explicit column identity,
CUSIP checksums, valid dates, positive bid, duplicates, maturity and freshness.
Unknown, zero, stale or future prices are not substituted into the portfolio.

Live Node connector returned 465 positive dated references for 2026-12-04. Tests
cover bid versus buy/EOD/yield separation, column changes, invalid dates, future,
stale and zero prices, duplicate securities, official date-format variants, and
the normal historical-form fallback. Full suite: 401 passed. No provider API key,
paid subscription or production deployment was introduced.

Methodology: https://tfx.treasury.gov/sites/default/files/2024-03/Appendix-1-2-4300.pdf
Public source: https://www.treasurydirect.gov/GA-FI/FedInvest/todaySecurityPriceDetail
Local browser validated exactly Brazil/United States/Europe; Brazil contains only
Tesouro Direto and Bank Deposits with the requested hints; Europe -> Bonds leaves
Issuer Country empty. U.S. Treasury selector loaded the live official catalog and
CUSIP 912797WE3 displayed a dated 2026-12-04 reference bid plus the source link;
reference terms resolved to Zero Coupon and 2026-12-08 maturity. Checks were
cancelled without saving any position. Local build/typecheck and changed-file lint
passed. Official reference display is connected; portfolio mark-to-market remains
explicitly incomplete, as described above, and is not claimed to be equivalent to
the existing Tesouro Direto valuation pipeline.

### Bond form parity review (2026-12-04)

Generic U.S. and European Bonds retain all existing bond families, reference lookup sources, fields and cost-based valuation. Country/region navigation supplies identity defaults only; Europe does not imply EUR. Dedicated U.S. Treasuries remain Sovereign/USD. Removed the portfolio purchase-cost informational sentence at the user's request; daily official reference bids remain informational and do not yet drive portfolio market valuation. Brazil Treasury and bank-deposit financial forms and calculations were not changed by this review. A Treasury market-value implementation requires explicit clean/dirty price semantics, Treasury-specific accrued interest, historical prices and coupon cash-flow treatment before enabling it.

## Verified U.S. Treasury market valuation (5 December 2026)

The prior informational-only connection is now integrated for newly added,
verified conventional T-Bills and fixed-rate Notes/Bonds. A server-owned
`treasuryMarket` contract stores original official terms and dated prices per
USD 100. Valuation includes Treasury Actual/Actual accrued interest with official
per-USD-1,000 rounding. Unsupported or unverified securities retain purchase cost.
Generic Bonds and Brazilian financial templates retain their prior policies.

Contractual coupons are read-derived, zero-unit external distributions for return
accounting. They do not create cash, persisted receipts or reinvestment. Market
maturity exits use nominal principal; the last coupon is separate. Quote refresh
precedes bond FX conversion. Historical month-end/flow coverage does not invent
a complete daily series: dependent daily risk remains unavailable when prices
are missing. Existing Treasury lots are not automatically converted.

See [Treasury market audit](us-treasury-market-audit.md) for calculation rules,
source limitations, history coverage, security boundaries and validation.

### Treasury entry availability and required purchase fields

New U.S. Treasury CUSIPs/ISINs always require server-verified market prices,
terms, indexes and historical boundaries, even when the client omits the market
request flag. Missing data prevents creation. The form keeps the daily reference
panel and shows a red availability error instead of offering purchase-cost
fallback or announcing successful market mode. Existing holdings are unchanged.
All international bond forms use Purchase Date as the display label, preserving
the stored `settlementDate` key and dated valuation semantics. Interest paid per
bond starts blank and requires an explicit value, including 0 when none was paid,
for every structure. Shared required feedback and submission validation agree.
Generic bonds and Brazilian deposits retain their existing valuation models.

### Individual holdings in Risk vs. Return

Analysis collects current-holding TWR observations alongside portfolio history
using the existing bulk reads and dated reporting-currency conversion. Server-side
summaries provide the same six completed-month periods as Portfolio/S&P 500;
only Risk vs. Return adds asset series. Sold holdings are excluded, and holdings
with insufficient data remain in the clickable legend without fabricated points.
Hover and selection show annualized return and sample annualized risk. Settings'
USD/EUR/BRL choice applies to every series. The chart's empty message is centered.
Trailing Returns reuses Monthly Returns' positive/negative cell backgrounds.
See performance-methodology.md for period, FX and missing-data conventions.

### Daily asset quotes and the position 1M window — 11 December 2026

Individual listed-asset and cryptocurrency quote charts use provider-native daily
price observations from the shared public listing-history cache (five minutes).
Currency must match the listing's verified native display currency. The cache is
shared with Holdings analytics and contains no private positions or transactions.
No daily price is reconstructed using today's or month-end FX. If public daily
history is unavailable, the chart retains stored observations without creating
new prices. Stored daily observations are no longer collapsed to one per month;
manual monthly observations remain sparse fallbacks. Treasury market-contract
charts retain their actual observation dates and use per-bond units consistently
with average prices and trade markers. Quote charts retain the average-price line
and Contribution/Withdrawal markers, and label the price series Market price.

Position Value Over Time uses one daily TWR reconstruction for all periods in the
asset page's existing native currency. The selected account/all-accounts ledger
provides quantities, dated funding, sale proceeds, fees and paid income. Average
remaining purchase cost supplies Invested amount. TWR links daily factors with
inflows at day start and outflows at day end. The 1M boundary is exactly 30 days before the selected date, other rolling
periods use calendar boundaries, YTD includes January 1 from a December 31
baseline, and All includes the first funded day's result and fees. Monthly
snapshots may still show NAV when daily TWR is unavailable, but Modified Dietz
is never substituted for a period percentage in this chart. Daily closes may carry over
at most seven calendar days, using only observations on or before the date.
Missing boundaries, unsupported histories, ambiguous transfers, unavailable FX
or quantities that do not reconcile with the selected holding leave 1M unavailable
with a centered explanation. CDBs and generic cost-only bonds do not receive
invented market-price histories. No holdings, quote records or backups are written.

Quote-chart All begins 30 days before the asset's first recorded portfolio
transaction. The shared public cache may retain a longer listing history for
market statistics, but private quote payloads are clipped before rendering;
account-specific views may narrow that range further. Price changes in this
chart are explicitly labeled Price change, distinct from position TWR.

### Shared quote-chart inspection — 11 December 2026

Every individual asset quote chart uses the shared AssetPriceChart interactions.
Contribution/Withdrawal dots retain their visible size but have a 26px hit target;
hover or keyboard focus shows the recorded date, execution unit price, quantity
and available total paid/proceeds in that page's native currency. Treasury nominal
quantities and unit prices use the existing per-bond scale. Missing money stays
unavailable rather than being inferred. The average-price line has a wider hit
region and exposes its value on hover/focus. Touch previews clear on release or
cancel. Charts are slightly taller (300px phone / 320px desktop), with subtle
horizontal price gridlines and denser Y-axis labels. No valuation, performance,
FX, transaction or quote-storage calculations change.

### Analysis cleanup and retry/error review — 13 December 2026

Risk vs. Return is chart-only, preserving period controls, holdings, benchmark,
click selection and tooltips. Its removed table no longer mounts duplicate-label
rows, which generated repeated React key errors for distinct CDBs sharing a name.
Scatter calculations now use a lightweight shared return/risk function instead
of computing and discarding the full quantitative suite for each asset/period.
The full suite remains in use by Quantitative Metrics. Volatility keeps its
existing table, with calculations deferred until that view is selected.

The local Next log also reported overlapping `pg` client queries. Remaining
parallel reads inside the edit/undo snapshot, quote-carry, quote-edit validation
and position-recomputation transaction paths now use `databaseReads`: serialize
one connection's queries while independent pool reads remain concurrent. Data,
transaction boundaries and validations are unchanged. No warning suppression is
introduced.

Quote retry policy now rechecks transient failures after five minutes, with a
30-minute maximum after repeated failures. Rate limiting and region/not-found
errors retain longer protective cooldowns; see quote-sync-job.md. Legacy stored
retry dates are honored up to the new policy limit without any destructive data
migration. Five-minute visible-page polling, execution locks, last-good values,
auth scoping and historical-backfill separation remain in place.

### Optional individual holdings in Drawdown — 13 December 2026

Drawdown starts with only Portfolio and S&P 500 visible. Every legend button
independently toggles its series, including those two defaults. Current holdings
use exactly their Risk vs. Return IDs, names and colors; additions appear after
refresh and fully sold holdings leave the legend/table. No bulk-selection or
reset control is added. A compact wrapping legend sits below the plot, with all labels fully visible
and no height limit, truncation or internal scrolling. The last enabled legend
item also shows its name, end-of-period drawdown and maximum drawdown below. Empty selections
and unavailable selected series have explicit feedback.

The Drawdown table always includes both defaults and all current holdings,
independently of chart selection, across the existing six periods. Stable row
IDs prevent duplicate-key errors for holdings with identical names; table color
dots match the legend. Shared Quantitative/Volatility tables retain their scope.

Asset TWR observations already loaded for Analysis are converted once into
normalized wealth curves in the Settings reporting currency, with no new DB or
provider calls per holding. Drawdown receives normalized wealth/date data, not
raw per-asset NAV and funding records. Only selected chart series are evaluated;
all-period maxima for every current asset are deferred until Table is opened.
Portfolio/benchmark and assets share period boundaries, peak resets and missing-
data rules through the same drawdown helper. Missing history produces gaps or
unavailable results, never a zero-risk estimate. Volatility is unchanged.

### Drawdown baseline detail interactions

Portfolio and S&P 500 legend clicks only toggle their lines. Mouse hover or
keyboard focus on either name temporarily previews its drawdown details; leaving
restores the last enabled asset's details, or the empty footer. Touch/coarse-
pointer devices expose a separate information button beside each baseline name
to open/close those details without changing line visibility. Pointer capability
queries and pointer type prevent emulated touch hover from sticking. Individual
asset clicks retain the enable-and-inspect behavior; disabling an asset clears
its inspection. No financial calculations change. Real-device touch verification
remains user-owned.

### Individual holdings in Volatility — 13 December 2026

Volatility now shares AnalysisSeriesLegend and its selection hook with Drawdown.
Both begin with Portfolio/S&P 500 visible; the expanded wrapping legend, hollow/
filled dots, asset line toggles, transient mouse/keyboard baseline previews and
separate touch information buttons behave identically. Table views always include
all current holdings with stable row IDs and Risk vs. Return colors, independently
of line visibility. Each graph retains its own selections. No bulk/reset controls
are added. Volatility selection details show end-of-period rolling volatility and
full-period volatility; missing values remain unavailable.

The existing normalized reporting-currency wealth curves supply per-asset daily
session returns without more database/provider calls or duplicate history payloads.
A first-actual-observation date distinguishes Drawdown's virtual funded baseline
from Volatility's established session-sampling boundary. The shared paired-wealth
helper preserves weekend accumulation, benchmark-session alignment and missing-
price/FX handling. Volatility remains 21-session sample standard deviation,
annualized at 252 sessions; table values use all sessions of each full period.
Only selected graph series are calculated; all holdings are evaluated for Table
when opened. Drawdown's financial calculations and Risk vs. Return stay unchanged.

### Positions header and gain attribution

Positions uses a compact header summary beside Holdings, rather than Overview
metric cards. Portfolio Value, Daily Gain (amount and percentage), and Total Gain
reuse the Overview valuation and performance engines in the reporting currency.
Table filters and native column mode do not change this portfolio-wide summary.
Total Gain includes realized and unrealized gains and recorded fees.

Acquisition price/FX metadata is prepared for both bulk Positions and scoped
asset detail reads; attribution must not depend on selecting an individual asset.
Price Gain and FX Gain are optional Position columns; default columns are unchanged.
They reuse the existing unrealized gain composition on remaining units, including
average-cost lot reductions and preserved acquisition FX across custody transfers.
Price Gain uses purchase FX; FX Gain measures currency movement on current native
value. Purchase-cost adjustments remain separate, so these two columns alone do
not reconcile to Total Gain. Native column mode uses native attribution (zero FX
for a fully covered matching currency). Missing composition is unavailable, not zero.
No extra database reads are needed for the per-holding composition callbacks.
First Purchase Date was removed; saved selections drop that retired identifier.

### Country distribution

Overview's Portfolio Distribution includes Countries. Direct securities use
recorded issuer/deposit countries; Brazilian domestic debt and Tesouro Direto use
Brazil. Listed stocks use Yahoo company-profile country, not exchange location or
geographic revenues. Flexible cash funds do not inherit their account country.
Bitcoin/crypto, cash balances, reviewed physical-metal ETCs and the reviewed CSH2
overnight-rate exposure are kept in Not Classified. Uncovered funds remain
Other, rather than inheriting their domicile, currency or collateral countries.

The authenticated, same-origin exposure endpoints read public data for current-date
allocation views. Overview preloads public classifications after hydration; the
legacy country endpoint remains compatible. US funds use TickerInside's
complete published `breakdown.countries_pct` and/or `fixed_income.by_country`, not
its abbreviated top-country summaries. European ETFs use the published justETF
country table plus its public Show more table. Known ISIN references accelerate
lookup; future European listings resolve their share-class ISIN from the matching
Financial Times public ETF identity page before requesting country weights.
Unsupported exchanges, absent classifications, malformed data and provider errors
remain Other. This is automatic best-effort coverage, not a guarantee of every
US/EU fund. Leveraged/derivative funds' disclosed assets are not a reconstruction
of derivative notional exposure. No paid API or account is required.

Public composition is cached for 24 hours, with four requests in parallel and
small input batches. A bounded browser cache stores public classifications only
(no account IDs, balances, quantities or gains), so reloads reuse classifications
immediately. Five-minute visible-page checks retry missing or expired data; source
failures retain the previous client result. Cold views show a quiet skeleton
instead of presenting incomplete country buckets as a finished chart. Existing quote/FX refresh is
unchanged. Countries keeps the same clean chart/table layout as other distribution views,
without explanatory paragraphs or a source panel. TickerInside attribution, when
its data is present, is a small linked information icon. Source provenance and
holdings dates remain in the data model for validation. Historical screens never use later holdings or a
current company profile. No quote, FX rate, ledger row or holding is written.

All country weights use the same reporting-currency holdings and whole-portfolio
denominator as the other distribution views. Partial country disclosures keep the
remainder in Other; known countries are never scaled up to hide missing coverage.
The geographic table omits gain attribution, as sector distribution already does.


### Fixed-income distribution and public exposure loading

Maturity and Fixed Income Sectors use the value of eligible debt, deposits and
money-market holdings as their denominator, excluding equity, crypto and gold.
Direct positions use dated contractual maturity and the recorded debt family.
CDB/LCI/LCA are Bank Debt; sovereign, corporate, agency, municipal, covered,
supranational and securitized instruments retain distinct high-level groups.
An absent maturity is Not Classified, never automatically treated as perpetual.
Confirmed open-ended deposits use No Fixed Maturity. The reviewed CSH2 synthetic
overnight-rate exposure uses Not Applicable for conventional bond maturity and
Money Market for its economic classification; collateral is not treated as its
bond portfolio. Other is the provider's explicit residual category. Missing or
incompatible disclosures remain Not Classified, including on historical dates
before the published fund breakdown. No explanatory text panels are added.

US bond-fund maturity/composition comes from TickerInside's published whole-fund
percentages. European iShares funds with verified issuer page references use the
official page's fundHeader ISIN and exposureBreakdowns fund weights, never the
benchmark or active weights. Currently EUNA is a reviewed European issuer reference;
other UCITS without a verified source remain Not Classified rather than inferring
composition from a fund name, average maturity or collateral. Wider future coverage
can be added through verified issuer references. Broad source maturity buckets
are merged only when wholly contained in the common bands; they are never split
by inventing holdings. Negative/leveraged percentages are not forced into a donut.

`/api/quotes/exposures` combines country and income classifications. US funds use
one public payload for all three views. Overview prefetches classifications once;
local storage and bounded memory retain only small public source breakdowns. Fresh
entries skip network requests for a day; missing results retry on visible-page
five-minute checks. Pending public requests are shared across remounts. The chart
build and slice geometry are memoized; slice geometry is linear in bucket count.
Existing quote/FX freshness, money precision and refresh policy are unchanged.
Overview reads are deduplicated by canonical date/currency within a request, and
Positions passes its existing portfolio performance to the month timeline instead
of computing it again. No user financial data is cached across authenticated users.

### Website and iPhone icons

`src/app/icon.svg` uses the existing Phosphor ChartDonut bold brand glyph on its
green circle. Static PNGs include the 180px Apple touch icon and 192/512px manifest
icons. The manifest uses standalone display without a service worker or offline
financial-data cache. Apple web-app metadata is set in the root layout. These
public icon/manifest files bypass authentication; investment and quote API routes
remain protected. The source glyph is the same one used in the application header.


### Integrated cash and receipt confirmation — 16 December 2026

CashBook enables the complete accounting scope per user. CashMovement stores
external deposits/withdrawals, exchanges and confirmed receipts, including dated
native/ USD/EUR FX snapshots. Trade cash debits/credits are derived from original
PositionTransaction payments, without copying or editing the investment history.
Same-day deposits fund day start; other events share a creation chronology so a
confirmed receipt or exchange can fund a subsequent same-day purchase. All
investment edits, historical corrections, undo and cash mutations use the same
user advisory lock and replay dated native balances. A positive final balance
never excuses an earlier deficit. Automatic funding covers the maximum affected
historical shortfall, with explicit confirmation, rather than adding a deposit
silently. Changing an automatic deposit's date or increasing its value is allowed;
undo removes that linked deposit even if it belongs to an earlier month.

Positions has compact cash balances, native-currency Cash Transactions and Pending
receipts. Investment entry fields are unchanged. Pending coupons and maturities
never fund a purchase. Confirmation asks only for the actual received amount and
date; no separate tax or fee fields are required. Projections are not realized
income. Supported contractual coupon calendars prefill an amount only when inputs
are complete; unsupported indexed amounts and Brazilian indexed coupons remain
blank for actual entry. Matured principal remains a holding receivable until
confirmation. Confirming a full redemption closes its later snapshots atomically;
a cost-bond coupon also carries acquisition-interest recovery into later snapshots.
Original investments are never modified by the migration.

As clarified on 17 December, the collapsible history is titled Cash and contains
only explicit cash records. Derived security debits/credits still enter every
dated balance and performance calculation, but appear only in investment
Transactions. Add Position → Cash is the single entry for deposits, withdrawals
and currency exchanges; it creates CashMovement records rather than holdings.
The cash summary has no separate add button. Receipt confirmation remains beside
the corresponding pending payment.

The native cash summary sits directly below the Holdings header and portfolio
metrics, above the colored asset filters and holdings table. Cash history stays
below the investment history. Cash balances are not investment rows, but are
included once in Portfolio Value and portfolio allocation denominators. Changing
the reporting currency converts the consolidated total without changing native
cash balances or historical acquisition references.

Cash history now provides native deposit/withdrawal totals per selected currency
and editing/deletion of deposits, withdrawals and exchanges. An owned-record
revision prevents stale corrections; all changes run under the shared investment
lock and replay every dated native balance. Insufficient historical funding rolls
back the complete correction. Amount-only edits retain captured FX; changing the
date captures the corresponding historical FX. Linked confirmed receipts remain
protected from isolated cash edits because their investment/cost records must
remain consistent. Financial tests use disposable schemas.

Pending receipts are shown in Notifications in the account menu on every page,
with a red dot while payments remain unconfirmed. The menu query is deduplicated
within a request and streamed separately from the page; no cross-user notification
cache or polling scheduler is introduced. Confirmation still accepts only actual
net received amount and date and credits cash only after success. No other
notification types are fabricated. Cash errors display dates as DD/MM/YYYY while
stored dates and action payloads remain ISO.

Whole-portfolio NAV, allocation, monthly ledger, TWR, XIRR and Analysis include
cash. Security trades and confirmed receipts are internal; only cash deposits and
withdrawals are external. Individual-security return histories retain their own
trade/distribution flows. Cash FX uses average cost, execution conventions for
linked security payments, captured references for external cash movements and
current dated references for valuation. Executed FX spread and fees affect P&L.
Cash arithmetic has its own 64-digit decimal constructor; investment math retains
its existing precision. Daily cash replay is linear over ordered movements and
observations. No cross-user financial cache or new background scheduler is added.
Five-minute visible-page quote/FX checks remain unchanged.

Prisma client reuse is keyed by generated model/field metadata and connection
identity. User-scoped clients are keyed by their actual base client, avoiding the
stale `cashBook` delegate crash during development schema regeneration. A missing
additive cash schema keeps existing portfolios usable and hides cash controls;
it never disables validation for an already active cash book.

Cash was activated in development on 17 December 2026 after user-authorized Neon
CLI OAuth independently mapped the configured endpoint to the `development`
branch. The additive migration and 93 funding deposits were applied with private
backups and an unchanged fingerprint of all 96 investment transactions, reusing
two sales. `scripts/migrate-cash.ts` requires explicit activation, a pinned
verified development endpoint, a private backup, source fingerprint equality and
an idempotent book check. `scripts/verify-cash-activation.ts` compares financial
records with the pre-schema backup and exercises cash and currency reporting.
Production was not migrated or deployed. Write tests still use disposable schemas.

### Manual dividends and unified transactions — 17 December 2026

Positions now has Add → Trade / Dividend / Cash / Convert currency. Trade preserves existing forms
and products, excluding the old Cash asset-type entry. The separate Cash dialog
uses the same money-movement form without an asset-type selector. Cash balances
remain above the filters; cash never becomes a holdings row.

Transactions has All / Trades / Cash / Dividends / Conversions filters. All is a dated union of
investment trades and explicit money records. Linked receipt investment sources
are excluded from the trade list so each actual receipt appears once. Individual
views retain their relevant native cash totals or recorded trade totals, with
asset/currency icons and the existing edit/delete protections.

Manual dividends accept an owned stock/fund, actual payment date, payment currency
(USD/EUR/BRL), positive net received amount and optional note. There is no inferred
personal tax or automatic dividend feed. An idempotent request creates a zero-unit
investment INCOME and matching native DIVIDEND cash record in one locked
transaction. Corrections/deletions update both sides, check ownership and revision,
and replay the entire cash history; a historical deficit rolls everything back.
Original purchases/sales remain unchanged. Closed previously owned stocks/funds
remain eligible, but payment cannot precede their first recorded purchase.

The Realized Gain detail shows Total dividends in the selected reporting currency
using captured payment-date FX. Later FX on retained cash is separate cash P&L.
Portfolio return uses actual security NAV plus cash and treats dividends as
internal income, while individual-security history retains its distribution flow.
Daily gain includes cash distributions for stocks/funds as well as bond coupons.
Receipt history conversion uses its captured references, including when a source
quote is subsequently corrected. JSON backup version 7 preserves these identities
and upgrades versions 5/6. Financial write tests use disposable schemas only.

### Enabled currencies and conversions — 17 December 2026

Settings → Currencies selects the supported USD/EUR/BRL currencies. Existing
accounts retain all three; new accounts default to USD. Main reporting currency
is separate and must be enabled. Currencies with assets, native cash or recorded
history cannot be disabled, even with zero ending cash. Changes use the shared
portfolio-edit lock; writes validate enabled payment currencies on the server.
A trade in a disabled currency rolls back and offers explicit activation before
retrying; cash funding remains a separate explicit confirmation. No market or
asset type is hidden based solely on listing venue. Current crypto execution is
USD. No implicit foreign exchange occurs when changing reporting preferences.

Cash/dividend/conversion currency pickers and secondary Overview/holdings totals
follow enabled currencies. Conversion requires two enabled currencies and sufficient
dated native funds, records actual sold/received amounts and a separate optional
fee/note, and affects cash only. Add → Convert currency and Transactions →
Conversions share the existing locked cash-edit/delete machinery. All shows one
exchange event with both native amounts and resulting balances, while Cash
excludes exchange legs. Amount is the event value; Cash Balance is the native
balance after the event. All also exposes derived balances for security trades.
Trade badges use Buy/Sell; external money uses Deposit/Withdrawal. Transaction
icons are slightly smaller; cash and All columns retain both amount and balance.

The additive dividend and currency-preference/note migrations were applied only
to the verified Neon development endpoint after a private backup. A read-only audit
retained 96 investment records, 93 funding deposits and 19 active holdings. No
real dividend or conversion was created for testing. Production is unchanged.

### Registration, transaction presentation and MCP — 17 December 2026

Public registration now requires main reporting currency, enabled USD/EUR/BRL
currencies containing that main currency, and an annual Risk-Free Rate from 0 to
100 with at most two decimal places. They are validated before account creation
and persisted in the existing user preference fields. The internal provisioning
helper supplies defaults explicitly; public requests cannot invoke that override.
Profile-update endpoints cannot bypass currency/rate settings validation. Decimal
risk rates are converted to plain numbers at the auth output boundary before
Better Auth clones user/session objects. Auth instances are invalidated across
configuration reloads and Prisma client regeneration.

Dividend/conversion forms no longer offer user notes, and the conversion/history
views do not expose a Note column. Existing stored notes and essential internal
financial markers remain preserved for history, calculation and backup fidelity.
The All transaction summary keeps Trades and Cash on separate full-width rows at
all sizes, with responsive cash totals that wrap instead of overlapping. The
Overview caption is Total Dividends.

MCP is available in its dedicated Settings card without a global activation step.
Copying the endpoint grants no access: each client requires explicit OAuth consent.
Connections can request reading or Read & Trade access, and each can be revoked
individually. Existing read-only grants never gain write permission automatically.
The legacy `users.mcp_enabled` column is retained but ignored; no schema or user-data
migration is required. See [MCP](mcp.md). No external connection, tunnel or
production deployment is created implicitly.

Automatic stock/fund dividend notifications remain deferred. The existing public
price feed does not establish a uniform, reliable payment-date/calendar contract
for every supported market/product; an ex-date is not the payment date, and
current quantity alone cannot establish entitlement. Manual net receipts remain
available, while contractual bond coupon forecasts keep the existing confirmation
flow. Forecasting never credits spendable cash without user confirmation.

MCP Connections now has its own Settings card, directly after Data Backup and
before Account Settings. The card displays each connection's actual read-only or
Read & Trade permission, last use and revocation control.

Historical coupon reconciliation is an explicit, one-time owner-approved operation,
not automatic receipt confirmation. `scripts/audit-pending-cash.ts` simulates receipt
credits against the chronological native cash ledger. The development-only
`scripts/reconcile-historical-coupons.ts` saves a private backup, applies the five
specified historical coupons and recalculates migration funding in one locked
transaction. It checks every dated balance and fingerprints all original investment
transactions; any mismatch rolls back the entire operation. Its default dry run
also rolls back. The accepted historical forecast values do not establish verified
broker net payments or change the requirement to confirm future actual receipts.

Cash deposits and withdrawals accept an optional 128-character note, visible only
in the Cash transaction table. Dividend and conversion forms retain no note input.
Purchase shortfall deposits default to the exact linked asset's ticker (or full
fixed-income name). `scripts/label-cash-funding.ts` fills empty historical funding
notes through stored source keys, preserving all amounts, dates, FX and trades;
it never matches purchases by proximity or overwrites an existing user note.

Analysis displays a Cash chart after Profit using daily closing native balances,
converted with dated reporting FX in one chronological replay. Same-day funding
and purchases do not create artificial intraday peaks. Missing nonzero-balance FX
produces a gap; zero cash does not require an exchange rate. The chart does not
change solvency rules or permit overdrafts.

Upcoming Payments follows Volatility and contains declared dividends, contractual
coupons and maturities for the next twelve months. Earnings announcements are
excluded. It shows the payment date, exact declared per-share precision, estimated
gross entitlement and the provider's annual dividend yield. Current holdings are
used only for prospective ex-dates; historical eligibility uses quantities held
before the ex-date, including securities subsequently sold. Forecast records are
excluded. Neither this calendar nor a source refresh confirms income or changes cash.

Dividend coverage uses public DivvyDiary security/search pages, with explicit ISIN
identity matching and exchange-aware ticker resolution. European cross-listings
require an independently verified Yahoo issuer name and one unambiguous ISIN.
Reviewed listing metadata and an exchange-qualified public FT fund identity can
resolve ETF aliases. Nasdaq declared cash events are an independent USD-listing
fallback. Access-restricted APIs are not used. Only public identifiers enter the
six-hour provider cache; private eligibility calculations remain request-scoped.
Failures stay unavailable and are retried, rather than becoming an empty successful
calendar. A compact Coverage control distinguishes unavailable coverage from a
valid calendar with no declared distributions and assets where dividends do not
apply. Arbitrary future coverage is checked dynamically and is not guaranteed by
the representative audit. Coupons remain distinct from Dividends in Transactions.

Declared dividends become virtual pending-receipt notifications on their payment
date. The owner can change the actual net amount, received currency (among enabled
currencies) and date before confirming. Declared amounts in other currencies stay
visible but are never implicitly converted or credited; selecting another received
currency clears the amount. Confirmation reuses the atomic manual-dividend engine,
including dated FX and ownership/cash validation. Components for one asset/payment
date/currency are grouped. An owner-scoped deterministic UUID based on provider event identity and existing manual
receipts prevent duplicate confirmation; editing the received date retains that
identity. Reading a calendar/notification never writes income or spendable cash.
To avoid silently importing historical dividends, suggestions start no earlier
than 17 December 2026 or the cash book's creation date, whichever is later.


Automatic quote-result refreshes notify mounted consumers instead of dispatching
through callbacks from disposed routes. The month-following URL update waits one
task after mounting, and queued quote-page refreshes check their component lifetime.
This preserves the five-minute visible-page quote cadence while avoiding automatic
router actions during initialization or after navigation/HMR disposal.
Cached dividend snapshots older than 24 hours are treated as unavailable until
successfully refreshed, preventing an indefinite stale-cache success after a
provider outage. They cannot produce new receipt suggestions while stale.

### Payment presentation and authorized MCP trades — 18 December 2026

Upcoming Payments uses filter-specific columns: coupon and maturity views omit
per-share amounts and dividend yield. Coverage lists only dividend-eligible
stocks/funds, excluding reviewed accumulating share classes and physical metals;
non-dividend asset types never enter that list. Sold holdings and successful empty
calendars without a positive dividend yield are omitted from Coverage without
being classified as permanent non-payers. Unknown stock/fund coverage remains
visible as Unavailable. Calendar Available means a successful calendar lookup,
not a promise of future distributions. Holdings have compact asset icons with
category colors retained in their subtitle, and the portfolio share is Weight.
Notification names use the same fixed-income name/maturity label as Transactions.

MCP adds a separate `portfolio:write` scope for explicitly authorized quoted-asset
purchases and sales. Existing read-only consents/tokens retain no mutation tools.
The consent screen and connection list identify Read & Trade grants. Broker money
is never moved: tools record portfolio transactions through the existing dated
purchase engine. Missing trade inputs are requested rather than guessed, including
screenshot/OCR values. New market listings require the same signed verification
as the application; unsupported contract products retain their application forms.
A cash shortfall rolls back the financial operation and returns the exact native
amount; a retry may add funding only after the user explicitly authorizes it.
Currency activation is never implicit. Server-side ownership and cash solvency
checks remain mandatory, with all financial writes tested in isolated schemas.

Quoted MCP trades use an explicit request UUID as their investment transaction ID
and a canonical input hash appended to the internal purchase/sale note. The
portfolio edit lock checks that identity before writing; identical concurrent
retries create one trade, and altered/edited requests are rejected. The marker is
preserved in backups alongside the transaction; after deliberately deleting a
trade, clients must not reuse its old request ID. Trade access does not expose
arbitrary SQL, backups, user management, broker execution, withdrawals or transfers.
The route marks affected financial pages for revalidation after a successful write.

Fixed-coupon contracts can retain an explicit finite `paymentSchedule` of broker
estimates, expressed per 1,000 face value in the native bond currency. It replaces
recurrence for projections only, uses the quantity held for that date, and never
extrapolates beyond supplied dates. It does not change contractual rate, purchase
cost, acquired interest, confirmed cost events, historical income or cash balances.
The owner-provided future calendar is distinct from verified broker credits.
`scripts/update-broker-coupon-estimates.ts` defaults to a dry run, pins the verified
development endpoint, saves a private backup, and fingerprints all cash/trade
history around its locked update. Historical receipt dates/amounts require actual
broker history; future estimates cannot establish historical credits. Existing
version-7 backup/restore preserves this additive contract metadata.

Owner-supplied historical broker credits can be corrected separately from future
estimates. The development-only `scripts/correct-historical-coupons.ts` reads a
private explicit plan, saves a backup and defaults to a rolled-back simulation.
The shared locked reconciliation corrects existing zero-unit income and matching
cash rows, captures actual receipt-date FX, and retains the original scheduled
entitlement identity to prevent duplicate suggestions. Acquired-interest recovery
and affected cost-valued bond snapshots are recalculated. Only migration funding
is rebalanced to the corrected chronology; original purchases/sales, unrelated
cash, quantities and receipt counts are fingerprinted and preserved. Every dated
native cash balance must remain solvent and end at zero. Stale plans roll back;
identical already-applied corrections are idempotent. Future broker estimates do
not overwrite the contractual rate or establish any past net amount.

Analysis has Dividends immediately after Cash with the shared period controls.
It accumulates confirmed DIVIDEND receipts within the selected period, starting
at a zero baseline; coupons and forecasts are excluded. USD/EUR/BRL conversion
uses captured receipt-date references through the same Decimal helper as the
Overview total. A linear daily replay avoids repeated full-history summation.
Missing required conversion data produces gaps rather than zero or current-FX
substitution. There is no benchmark, projection or negative scale. Tooltips show
cumulative Total Dividends from the period start through the hovered day. With
no receipts the recorded portfolio history remains a zero line.

Account language is independent of reporting currency and enabled cash currencies.
New registrations can select English or Brazilian Portuguese; existing accounts
start in English. Settings exposes Main Language before Portfolio Currency. The
additive `users.locale` column accepts only `en` and `pt-BR`. The authenticated
session reads the stored preference on each request; cookie session caching stays
disabled. The language action validates the value and scopes updates to the signed-in
user. Anonymous pages retain English by default; a private preference cookie can
retain a previously selected language.

`src/lib/i18n` provides a request-scoped server translator, a React language context,
a reviewed Brazilian investment vocabulary and locale-aware presentation formatters.
The catalogue is bundled locally; translation needs no external API. UI labels,
validation, notifications, metric explanations and calendar controls use this layer.
Unknown provider diagnostics use a localized generic error in Portuguese. User asset
names, notes, tickers, contractual product names and protocol identifiers remain
unchanged. Routes, provider fields, stored taxonomy, raw date/number inputs, backup
contracts, Decimal calculations and historical FX references are not localized.
Financial formatting helpers retain English defaults for existing non-UI consumers.

Run `scripts/check-i18n-coverage.mjs --strict` for declared display-copy coverage.
The language integration check uses a disposable development schema, verifies
registration/defaults/session updates and rejects invalid preferences without
creating financial records. Production requires the reviewed additive language
migration during a separately authorized release.


Browser sessions use a persistent HttpOnly cookie and a renewable 90-day lifetime,
with database renewal due once per day. Sign-in explicitly requests persistence.
The authenticated profile mounts an event-driven session check on visible return
or pageshow, throttled to once daily per tab, so iPhone standalone reopening can
renew the browser cookie as well as the database expiry. This does not poll while
hidden or store tokens in JavaScript storage; only a retry timestamp is stored.
Temporary failures retry on a subsequent visible return after an hour. Manual
sign-out, password-change revocation and server-side session validation remain
unchanged. Expired/revoked sessions are never resurrected. Browser deletion of
cookies or 90 days without activity still requires sign-in. Existing OAuth/MCP
access-token and refresh-token policies are separate and unchanged.

## Configurable portfolio benchmark (19 December 2026)

`User.benchmark` defaults to `SP500`; `CDI` and `USD` are additional references.
The preference uses the portfolio edit lock, enforces CDI/BRL eligibility and
never changes holdings, trade FX or cash. Overview, Analysis and native-position
beta share the selected source. Dated level conversion supports USD/EUR/BRL;
unavailable history is not substituted with another reference. Public CDI/FX
requests are cached independently of private portfolio data. Market quote strips
remain market quotes, rather than changing identity with the benchmark.

Quote-refresh failure toasts expire after ten seconds. Details remain on Quotes;
visible-page five-minute checks and their freshness policy are unchanged.

Receipt confirmation returns its mutation result before refreshing the dynamic
portfolio pages. The notification dialog closes on success, removes the confirmed
item locally while fresh server notifications load, and remains dismissible during
a slow request. Failed requests release the save state and do not imply a failed
commit; source-key idempotency makes a retry safe. Bond receipt validation reads
owned pending bond receipts directly instead of querying unrelated dividend
providers. Cash receipt confirmations still capture actual date/amount FX and
never create a second credit for the same entitlement.

New conversion source pickers use the already-loaded current native cash balances:
only enabled currencies with a strictly positive Decimal balance are offered.
Destinations remain enabled currencies other than the source. Editing historical
conversions retains its original currency linkage; backend dated replay and the
portfolio edit lock continue to enforce solvency and concurrent-spend protection.

A shared compact cash summary appears below the Cash/Conversion dialog heading
and below the new-trade dialog heading, independently of the selected asset. It
lists every enabled currency in native units, including zero balances. Dialogs
reuse the current cash snapshot already loaded by Positions; no additional quote,
FX or balance request is introduced. Unavailable balance data stays unavailable.
The dividend form, asset detail screens and existing asset-edit forms are unchanged.

## Quote navigation and display — 21 December 2026

The shared header quote link presents a static circular refresh icon in the primary green color and numeric update age (minimum 1 min), with its
full label on hover/focus. Its current-request fallback uses the same component.
The existing visible-page opening check and five-minute interval remain unchanged,
including deduplication, provider TTLs, failure backoff and hidden-page behavior.
Phone Quotes access remains in the profile menu. The duplicate Positions link was
removed; search, class chips and selector filters now share one responsive flow.

The Last Update card no longer infers scheduler status from VERCEL_ENV. This flag
was not proof of an active unattended job. No external scheduler was activated;
the owner explicitly accepts updates resuming when the application is open.
The optional Neon hourly configuration and manual GitHub workflow are untouched.
BTC still uses the existing dated reference conversion for its primary USD display;
only its auxiliary BRL caption was removed. Provider keys, observation timestamps,
quote dates and stored prices remain unchanged. Failure details remain in history
and accessible tooltip/screen-reader text; only the row's source caption is shorter.
Update History renders closed by default, preserving its existing pagination.

## Cash action menu and expenses — 21 December 2026

Add uses one trigger without a dropdown caret. Cash opens a nested menu with
Deposit, Withdrawal, Taxes and Fees, and Convert Currency. The chosen action
opens its own form without a second movement selector. All cash forms accept
notes; conversion history exposes the recorded note. Available balances and
enabled-currency restrictions remain shared with the existing forms.

Manual TAX_FEE cash movements use the existing string kind and note storage;
an additive check-constraint migration permits the new kind without rewriting
historical data. They debit their
native currency, replay dated solvency, and remain editable/deletable with the
existing revision and ownership checks. They are internal expenses, not external
withdrawals: NAV/TWR include the debit and cash P&L recognizes the expense once,
with the operation's captured FX. Funding totals exclude these costs. CSV export
includes their native amount and distinct expense transaction type. Backup
restore validates the same derived cash legs, including the expense marker.

Cash withdrawals and expenses select only enabled currencies with positive native
balances, like conversions. Deposits offer every enabled currency. The form checks
the entered principal against the displayed balance; the server independently
replays dated balances under lock and rejects any negative cash boundary.

## Funding choices and coupon corrections — 22 December 2026

A rejected purchase retains its entered fields. Its server response includes
native balances and only the enabled currencies whose reference equivalent can
cover the entire shortfall on the purchase date. No client-side balance request
or progressive loading is used. If none qualifies, the prefilled deposit opens
immediately; otherwise a compact choice shows a primary green Deposit action,
a green-outlined Convert Currency action, and a borderless ghost Cancel action,
using the shared button primitive. Conversion source choices are restricted
to the eligible currencies. Both paths reuse the cash forms, prefill the missing
amount/date, and validate minimum funding; conversion locks the receiving currency
and requires actual paid/received values.
The investment's own trading currency and execution fields are unchanged.
Deposit confirmation still authorizes the existing atomic deposit-plus-purchase
transaction, with optional user notes. Conversion is a separately confirmed cash
movement; after saving it the client retries the original purchase. If that
purchase fails validation, the saved conversion remains and the original error
is preserved. Cancelling either funding form creates no cash or purchase.

Confirmed coupons expose the cash editor in All and Cash. Under the portfolio
lock, an edit changes the linked income transaction, actual cash date/amount,
operation-date FX, and the matching cost-recovery event together. Cross-month
corrections move income to the appropriate position/month; positive held cost
snapshots are revalued from the earliest affected month. Same-date edits retain
captured FX. Deletion removes the linked income/cash/cost event and makes the
scheduled receipt pending again. Every change replays all historical cash
balances; stale revisions, foreign ownership and unfunded earlier purchases
roll back the entire correction. Existing purchases and migration deposits are
never rewritten to finance an edit. No schema migration is required.

Transaction controls use white edit icons and red delete icons in every view.
Coupon Received, Currency Exchange and liquidated-position counts use the
reviewed bilingual labels rather than untranslated interpolated fragments.

Funding eligibility uses exact Decimal comparisons without rounding balances or
combining currencies. Foreign cross rates require a common reference fixing no
later than the purchase date and within the existing seven-day reference window.
Absent/stale FX offers Deposit only. This is an indicative affordability check;
actual conversion amounts and fees still determine solvency before saving.

Shared field feedback recognizes the registered English key, its display label,
and localized unit-bearing variants. Alias resolution is memoized by language
and key set rather than repeated for every keystroke. Invalid required controls
show their red outline immediately in both languages; valid controls clear the
outline, and optional fields remain neutral. Required-field counts use complete
localized singular/plural messages.

### Holdings and transaction workspace

Positions keeps portfolio totals, cash wallets and Add above two primary tabs:
Holdings (Ativos in pt-BR) and Transactions. Holdings retains Position, Price,
Performance and Risk views, filters, column preferences and sold-position toggle.
Month By Month remains below Holdings. Transactions mounts on its first visit,
then remains mounted while hidden so category, search and currency filters survive
switching tabs without another data fetch. Asset rows lazily expand an account-
and asset-scoped trade history with its own bounded scroll area; cash is not an
investment position.

The transaction workspace uses category-specific columns and native execution
currencies, while aggregate trade contributions and withdrawals remain in USD.
Dates use a small calendar; editable cells have explicit Save/Cancel and localized
inline failure messages. Cash, dividends, coupon receipts and bonds reuse their
existing revision/ownership/cash-replay correction actions; quoted trades reuse
transaction corrections. Total edits preserve quantity and commission and derive
unit price using decimal arithmetic, rejecting unsupported price precision.
Trade notes use a URI-encoded user-note suffix, separate from canonical execution
and FX markers. Note-only edits preserve legacy fractional-cent settlements.
No automatic migration or historical data rewrite accompanies these UI changes.


### 22 December 2026 — compact transactions and lower database traffic

Inline transaction inputs overlay the unchanged display footprint. Calendar and
Save/Cancel controls do not participate in table sizing. The main transaction
list no longer contains vertical overscroll; expanded asset histories keep their
bounded height but allow scroll chaining back to the page. Summary sections use
compact groups and filter widths fit the full translated labels. Opening balances
remain historical records but are not offered as movement-filter choices.

The mobile header retains the portfolio mark, all three navigation destinations,
and the quote-age button outside the account menu. Desktop structure is preserved.

Savings registrations, product forms, mutation actions, automatic refresh and
interest/tax engines have been retired for every country/currency. New asset
schemas and classification changes reject Savings. Only read-only legacy contract
parsing and stored taxonomy survive for backups and historical presentation. No
asset, transaction, account, schema migration or personal backup was deleted.

The user permanently approved a 30-minute visible-page quote check interval in
place of five minutes. Initial/visibility checks share that client cooldown;
provider freshness rules, retries and daily reference-rate semantics are unchanged.
This supersedes earlier five-minute visible-page descriptions in this document.

A single authenticated render now shares one daily USD/EUR history read and one
monthly FX series read across cash, gains, timeline, ledger and performance.
Original date predicates are applied by consumers. Duplicate gain-input reads for
the same month/asset also share one result. These are React request-local caches:
there is no persistent private cache, cross-user sharing or stale data retained
between requests. Mutable calculation arrays/position values are copied before use.

The reported Neon alert is public network transfer, not compute capacity. The
changes reduce repeated reads and periodic checks, but cannot recover consumed
monthly allowance or establish a guaranteed free-plan budget. No new database
integration tests were run after the 98.5% alert. Vercel remains paused and was
not deployed; attributing its prior CPU usage requires its Usage/Observability
breakdown, separate from Neon transfer accounting.

## Docker development database

From 24 December 2026, `scripts/docker-local.sh` provides a dedicated loopback-only
PostgreSQL development target using the existing Compose service. Next.js runs on
the host. The wrapper validates `.env.docker`, never overwrites remote environment
files and never falls back to Neon. The persistent local volume must be restored
and verified separately; container startup does not migrate a remote portfolio.
Production connections and migrations remain separately authorized.

### Cash rows in Holdings — 24 December 2026

Holdings projects existing dated cash balances into currency rows; it does not
create cash assets or change financial accounting. The top summary remains. The
closed-position toggle includes zero cash balances. Expansions use the cash replay
already read by Positions, including security payments and proceeds, so the Cash
transaction filter continues to contain explicit cash movements only. Quote/FX
queries remain request-cached. Native amounts, converted values and weights use
matching reporting-month references with the existing dated FX fallback. Unsupported
security statistics display unavailable values. Product Type, Market, Country and
Currency can be selected as columns; issuer country remains unavailable where it
has not been recorded and is never inferred from listing venue.

Holdings numeric unavailable values use a user-requested zero display placeholder,
with explicit unavailable hover/accessibility text. This presentation convention
never changes null metrics, financial calculations, sorting or provider coverage.
Numeric zero tones are neutral; identities retain both ticker and saved asset name.

Transaction conversion summaries deduplicate the existing out/in/fee legs by
movement ID and sum sold principal, received principal and fees in separate native
currency buckets using Decimal arithmetic. They follow transaction search/movement/
currency filtering and never change balances, trades or FX rates. Dividend summary
counts use the filtered receipt records and distinct linked assets. These summaries
reuse Positions data already in memory and introduce no additional database reads.

Price formatting is presentation-only at two decimals. The inline transaction
editor still receives the exact stored/canonical execution price and quantity;
changing a display formatter never rounds persisted trades, fees or FX. Transaction
notes keep their full stored text despite a two-line read-only preview. Demo asset
names remain synthetic account fixtures; the real portfolio retains its saved names.

The December 2026 period review retained the existing two period families. Short
windows serve cash-flow/profit charts; longer windows serve statistical comparisons
based on completed monthly observations. This review changes no return, volatility,
annualization or FX formulas. See docs/performance-methodology.md for full-history
and minimum-sample requirements. Transaction date alignment, summary icons and
compact payment-coverage statuses are presentation-only.

## Transaction spreadsheet import and export (26 December 2026)

Transactions owns its upload/download controls beside the primary record tabs.
The account Settings export card was removed. CSV and XLSX share the explicit
native-money format in `docs/transaction-files.md`. Parsing is local and lazy;
new assets are completed using a draft-only variant of the normal asset form.
No database draft, migration, extra polling or background provider job is added.

Financial checks and final import reuse the existing application services in one
user-scoped transaction. A check rolls back; a signed plan/state proof authorizes
an explicit final confirmation. Bulk edits skip individual undo snapshots and
share dated public FX lookups. The final cash replay and ownership/quantity checks
remain mandatory. Whole owned histories round-trip with their original records
and valuations, while new rows use normal domain rules. Shared quotes cannot be
supplied by the spreadsheet. Existing JSON backups remain compatible.

## New asset product coverage

Every added product must undergo the cross-surface review in
[asset product coverage](asset-product-coverage.md), including all distribution
views, charts, class colors, records and transaction-file compatibility.


## Phone presentation refinement (30 December 2026)

Below 640px, primary navigation keeps its accessible labels while displaying icons.
Transaction categories use two rows of three buttons. Transaction dates remain on
one line, and asset history expands immediately below the holding identity before
its metrics. Desktop keeps the existing table expansion and navigation labels.

The shared small-screen subscription narrows chart axes, tick labels and panel
padding only on phones. Currency remains available in chart details; mobile axes
omit repeated currency prefixes. No observations, formulas, palettes or allocation
ring geometry change. Sector refresh retains the rendered allocation while loading;
one help control contains coverage information and required source attribution.


## Registration and mobile density review (30 December 2026)

Registration guides Account, Preferences and Portfolio before submitting one atomic
account/initial-portfolio creation. Benchmark is validated with enabled currencies.
The optional financial profile remains account-wide. Mobile records use tighter
label/value spacing; navigation stays centered and portfolio reference fields align.
Allocation has no coverage help icon; required source attribution remains a text link.
The retired market strip no longer forces BTC or Selic target polling. Financial
valuation references remain unchanged. See [security review](security-review-2026-12-30.md)
for verified boundaries, dependency fixes and remaining release decisions.

### Portfolio-scoped quote presentation

Quote presentation resolves the selected portfolio month through the ownership-scoped
client and includes only its positive holdings plus required exchange-rate symbols.
Run history and summaries filter results before deriving status; inspected-run state
uses a portfolio-specific key. Public market prices remain shared by symbol. The
scheduler chooses the latest month for each portfolio and deduplicates symbols, so
shared holdings reuse one provider request/cache entry while manual overrides and
financial records remain independent. The disposable multi-portfolio test exercises
both boundaries and provider-call deduplication.

### Responsive detail and summary presentation

FitSingleLine measures rendered content and reduces its requested font size only
when needed on phones. Positions keeps value, daily result and total result in
original-order columns; cash uses one intrinsic line with uniform group gaps.
Internal asset/pension charts use smaller phone axes and compact monetary ticks,
retaining full values in tooltips and desktop settings. Pension names are editable
in the page title. Selecting the current main section scrolls to the page top.

### Scrollable holdings and transaction tables

The pinned-data-table presentation preserves semantic table structure across
breakpoints. Asset/Currency is the first transaction column; period tables retain
their period identifier. Sticky first cells use an opaque panel background and
separate table borders. Holdings expansion renders a separate row at every width,
with a bounded nested scroll region independent of the selected holdings columns.
CompactAssetName supports ticker-only phone identities while retaining full names
in tooltips. No financial field, persistence contract or provider behavior changes.

CompactAssetName reserves a phone block for the name and a separate maturity
line, measuring both horizontal clipping and vertical line clamping for tooltips.
Transaction cash-income identities derive a display ticker only from a listed
asset and render that ticker before hiding the phone name. Chart header changes
affect presentation only; period filtering and underlying series are unchanged.

Holdings totals render below the scroll container rather than in a spanning table
footer. This decouples financial-summary intrinsic width from data-column sizing;
selected phone columns can size to their labels and values without redistributing
summary width across the table. Financial totals and calculations are unchanged.

Holdings totals format their converted numeric values with the account locale
and render the currency code in the label only. Conversion still uses the shared
nativeUnitPrice calculation and existing FX inputs; no accounting semantics change.
