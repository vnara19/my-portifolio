# Portfolio product review — 18 December 2026

## Scope and limits

Read-only review of the current application routes, entry forms, account settings,
portfolio calculations' presentation boundaries, and supplied desktop/phone images.
The browser access host was unavailable, so this is not a new live visual or
usability-test certification. No portfolio data or product behavior was changed
for this review. Brokerage API integration is a separate subsequent decision.

## Assessment

The existing Overview → Analysis → Positions structure is appropriate for a
personal investment tracker. Native cash, dated FX, confirmed income, correction
controls, country/sector exposure and bilingual copy provide a substantial base.
There is no evidence-based reason to remove an existing chart or redesign the
desktop layout. Profit in money, percentage return, cash and distributions answer
different questions; they are not duplicates merely because they share dates.

An advanced individual investor can use this product. Serving beginners needs
easier historical setup and less reliance on investment terminology. Supporting
professional client reporting needs additional data reconciliation and reporting;
advanced statistics alone do not establish that level of readiness.

## Screen review

| Area | Keep | Concrete opportunity |
| --- | --- | --- |
| Overview | Summary, evolution, distribution and daily movers | Keep period/currency and valuation limitations clear without explanatory paragraphs everywhere. |
| Analysis | Existing return, income, drawdown and risk views | Let users collapse less-used panels; no additional chart is necessary now. |
| Positions and Add | Trade/dividend/cash separation and atomic shortfall funding | Import history with preview and duplicate detection instead of requiring repeated manual entry. |
| Transactions | Editing, deletion, native amount and running cash balance | Add a reconciliation workflow against a statement; retain a durable history of corrections for professional use. |
| Payments | Pending confirmation before money becomes spendable | Keep contractual entitlement, broker estimate and actual credit distinct; estimates must not silently conceal an actual payment. |
| Quotes | Source/date information and explicit unavailable data | Surface valuation quality consistently in analyses, especially purchase-cost bonds. |
| Settings | Language, reporting/enabled currencies, account and MCP controls | The Backup card currently offers transaction CSV only, while full JSON export and restore logic exist elsewhere. Make complete backup/recovery accessible. |

## Priorities before expanding the interface

1. **Payment reconciliation and data quality.** Resolve the currently disputed
   Morgan payment using its actual statement line. Purchase-cost bond return
   histories do not measure market-price fluctuations; portfolio risk measures
   should not imply otherwise. The existing bond notice is worth retaining.
2. **Specific corporate-action support.** Add a reviewed split/reverse-split flow
   that changes units and per-unit basis without inventing contributions or gains.
   No dedicated corporate-action flow was found in the current product. More
   complicated reorganizations can follow when needed.
3. **Practical entry and recovery.** Expose statement/CSV import with preview,
   mapping and deduplication, and complete backup/restore. The current
   TradingView-import domain utility is not a general user-facing import flow.
4. **Appropriate comparisons.** The current comparison pipeline is S&P 500.
   A configurable verified benchmark would serve global or Brazilian fixed-income
   investors better. Keep currency, total-return methodology and dates comparable.
5. **Explain the result, not just its total.** A compact breakdown of price,
   distributions, fees and FX would help users understand returns. This is a
   reporting feature, not a reason to add another dashboard chart.
6. **Commercial account readiness.** Self-service password recovery and account
   verification are gaps in the current auth flow. Professional reports by date
   range and durable edit provenance are more useful next additions than further
   statistical panels. Tax-specific calculations require a separate scope; net
   dividend entry should remain simple.

## What not to expand now

Do not add earnings/news, trading signals, derivatives, a sidebar, a fiscal engine
for three jurisdictions, or another layer of charts just to match competitors.
Do not remove the existing advanced measures; optional collapsed panels preserve
their usefulness. The USD/EUR/BRL scope is deliberate, but does not mean support
for every European currency. GBP/CHF expansion and multi-client workspaces should
follow demonstrated demand rather than complicating initial entry.

## Comparative evidence

- [Sharesight performance](https://www.sharesight.com/eu/investment-portfolio-performance/)
  distinguishes capital, distribution and currency effects, supports selectable
  benchmarks, and describes underlying ETF exposure.
- [Sharesight reports](https://help.sharesight.com/reports/) separates performance,
  allocation and tax reports and offers spreadsheet/PDF export.
- [Portfolio Performance](https://help.portfolio-performance.info/en/) combines
  accounts, cash flows, imports and both TWR and money-weighted measurement.
- [TradingView's split workflow](https://www.tradingview.com/blog/en/stock-split-handling-in-portfolios-60319/)
  uses a separate confirmed corporate-action record rather than a fictional trade.
- [IBKR PortfolioAnalyst](https://www.interactivebrokers.com/en/portfolioanalyst/features.php)
  emphasizes consolidated reporting and detailed cash, income and corporate-action
  activity. Its broader banking/debt features are not required for this product.

These establish useful comparison points, not a requirement to copy every feature.
