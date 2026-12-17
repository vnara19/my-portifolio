# Dividend calendar validation

On 17 December 2026, the read-only public-provider audit tested 32 instruments:
US shares AAPL, MSFT, KO, JPM, AMZN, TSLA, BRK-B; US ETFs VOO, SCHD, BND; REITs O and AMT;
European shares SAP.DE, SIE.DE, ASML.AS, AIR.PA, VNA.DE, SAN.MC; UCITS ETFs VUSA.AS, VWRL.AS,
VUAA.DE and EUNA.DE; Brazilian shares PETR4.SA, VALE3.SA and ITUB4.SA;
FIIs HGLG11.SA and KNRI11.SA; plus five additional portfolio listings.
The first 27-instrument run resolved 26. AIR.PA initially failed the strict
exchange match because DivvyDiary represents Airbus using Frankfurt. A targeted
retest passed after matching its exact ticker and independently verified issuer
name to one ISIN. The final expanded run resolved 31 of 32; a targeted BRK-B retest
then passed after translating the search punctuation to BRK.B while retaining
exact share-class validation. All 32 representative instruments resolved after
these fixes. AMZN, TSLA and BRK-B returned valid empty dividend calendars. All five existing
portfolio market securities returned calendars. Empty distributions on accumulating
funds or metal securities were valid data, not provider failures.

Public pages were checked for Apple (US0378331005), SAP (DE0007164600), Petrobras
preferred shares (BRPETRACNPR6), distributing Vanguard S&P 500 UCITS
(IE00B3XXRP09), and accumulating UBS MSCI World (IE00BD4TXV59). The parser retains
only records explicitly marked `forecast: false`, with valid ex/payment dates,
positive amounts and native currency. Provider annual dividend yield is not used
as a per-payment amount. Public examples were cross-checked against:

- SAP AGM dividend announcement: https://www.sap.com/docs/download/investors/2026/agm/sap-se-agm-2026-dividend-announcement.pdf
- Petrobras declared payments: https://www.investidorpetrobras.com.br/acoes-dividendos-e-dividas/dividendos-e-jcp/
- Vanguard distribution details: https://dividendregistry.com/dividends/VUSA/calculator/
- DivvyDiary data explanation: https://divvydiary.com/en/help

Yahoo calendar samples for AAPL, SAP.DE, PETR4.SA and VUKE.L did not provide
uniform exact payment amounts and dates. They were not adopted as a dividend
payment feed. The attempted B3 cash-dividend query returned no usable records;
Stock Events API requires Pro, and DivvyDiary's direct API denied anonymous access.
No restricted API access was circumvented. The integration uses publicly rendered
pages instead, plus Nasdaq public declared-cash events where applicable.

Run `pnpm exec tsx scripts/audit-dividend-coverage.ts` for an expanded read-only
provider audit. Run `pnpm exec tsx scripts/verify-analysis-cash.ts` to verify
cash chart reporting in USD/EUR/BRL and current future payments without changing
any holdings, receipts or cash. Neither a sample audit nor a public-page adapter
proves complete coverage of every future listing; live failures must stay visible
in the nonintrusive Coverage control. Announced gross amounts are not brokerage
net receipts. Actual received income remains explicitly confirmed/manual. New declared payments become pending notifications on their payment date, with an editable net amount, enabled received currency and actual date; historical dividend backfill is not automatic.


The isolated declared-payment scenario uses synthetic listing history to avoid
network-dependent prices. It confirms an estimated USD 2.50 declaration as an
actual USD 2.10 net receipt, validates idempotency, and checks Positions, daily
Gainers/Losers, Holdings Performance, received-dividend totals, NAV and both asset
and portfolio TWR in USD, EUR and BRL. Existing volatility, risk, drawdown and period
statistics reuse those TWR observations; their formula suites are also tested.
Recorded dividends do not alter security quantity, unit quote, average acquisition
price or unrealized price gain. They enter realized income and native cash once.
