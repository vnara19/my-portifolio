# Import, market data and splits — 28 December 2026

## Interface and import

- Cancel/close clears the selected file, prepared assets, errors, replacement flag and confirmation. Reopening Upload starts empty without a page refresh. The Add menu opens the same uploader.
- Pending asset rows are compact. Optional owned-asset matching is collapsed; the generic explanatory paragraph is hidden. Names and completion actions remain visible.
- Listed/crypto file prefixes now initialize the right product family and ticker directly, like contract namespaces. The supplied six-asset / 154-transaction CSV was reproduced in the integrated browser; GETTEX opened the European trading form directly. Notes are not responsible for the identity differences.
- Exact exchange verification is retained. The provider did not identify three GETTEX/TRADEGATE listings automatically; they remain unresolved rather than silently becoming another exchange.
- Holdings header and footer count cash consistently. Default value-descending order now interleaves cash balances with securities. Required scrolling remains inside the Columns menu, with contained overscroll. Asset header and identity widths/padding were aligned and row density reduced.
- Exchange badges use official-domain favicons with text fallback. In browser, Nasdaq and B3 icons loaded; unavailable icons retain their exchange label. Transactions include an Exchange column using verified listing metadata.

## Market data

- Price and Performance compare public provider observations without replacing the terminal point with a private/demo valuation. Position cost/valuation inputs remain unchanged.
- Browser: Apple public price USD 345.67, change +0.95%, capitalization USD 5.02T. Previously a demo valuation of USD 243.27 had been inserted into the public history, manufacturing a negative market change.
- The public Bitcoin series starts on 2014-09-17. Its All Time figure therefore differs from TradingView's earlier series; no extra prices are invented. The header help explains provider-dependent coverage.
- Yahoo chart responses did not supply capitalization for AAPL, PETR4.SAO or SAP.DE. Added an exact-symbol, positive-value, bounded Nasdaq public-summary fallback for verified U.S. equities in USD only. ETFs are excluded because fund assets are not issuer equity capitalization. Other unsupported capitalizations display a dash rather than a false zero.

## Corporate actions

- Add menu, transaction category and movement filter support forward/reverse splits. Quantity remains editable only through transactions, as requested.
- Ratios use new units : old units. Splits apply before trades on the effective date, require prior ownership, and are limited to listed stocks/funds (including FII/REIT/ETF/ETC classified as listings). Crypto, cash and debt contracts are excluded.
- Persisted as explicit canonical Stock split ratio metadata in an existing zero-cash quantity-adjustment ledger event. The user note remains separate and exports literally. No schema migration or existing-record rewrite is required.
- Chronological replay recomputes quantity deltas when earlier transactions change; dated carry-forward replays later splits. Average total basis is preserved, including proportional native cost-lot unit/price adjustments. No cash, commission, dividend or realized gain is created by the action.
- Duplicate asset/date splits and nonpositive/equal/excessive ratios are rejected. Fractional security precision is retained up to 12 decimals; cash-in-lieu is never inferred or silently rounded. Editing a split uses delete/re-add so the ratio cannot be lost in a generic income editor.
- Seven-column CSV supports Side=Split, Qty=numerator, Fill Price=denominator and zero Commission. The downloadable example includes a split (26 distinct purchase assets, 42 movements). Dry-run and signed confirmation apply normally.

## Verification

- 628 unit tests passed; added focused coverage for split replay, ratios, preserved basis, CSV and exact-symbol capitalization. Final targeted market-view verification is recorded in the local test output.
- Local Docker disposable-schema regression passed for existing import families, append/replacement round trips, ownership isolation and rollback. New scenarios passed for forward/reverse splits, duplicate rejection, compact export, dry-run rollback, confirmed split import, earlier-purchase edits and split deletion across reporting months.
- Integrated browser: fresh reopen after Cancel, direct listed form, Add > From File, split dialog/category/table, 30 positions including three cash balances, value ordering including cash, Columns contained scrolling, and corrected market metrics. No user portfolio import or split was confirmed.
- No Neon/Vercel changes, deployment, account deletion or user portfolio cleanup. Both existing portfolios remain preserved.

References: SEC stock-split overview (https://www.sec.gov/answers/stocksplit.htm), TradingView split handling (https://www.tradingview.com/support/solutions/43000765406/), and Nasdaq public quote summary (https://api.nasdaq.com/api/quote/AAPL/summary?assetclass=stocks).
