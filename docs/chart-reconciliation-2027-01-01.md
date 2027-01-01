# Chart reconciliation after January rollover

The copied portfolio records matched, but opening the live application created the
new January reporting month. That runtime transition exposed two calculation/
presentation defects that the original data-copy checks did not exercise.

## Automatic accrual posting

Eight January fixed-income balance adjustments referenced December's last official
fixing. The generated view assigned their posting date to that December fixing,
even though they belonged to January. December's quantity reconciliation then
failed and invalidated 31 portfolio observations, breaking linked returns and
several dependent charts. Automatic entries now post no earlier than their own
reporting month. Their amount, quantity, ID and real fixing note remain unchanged.
No stored user transaction is rewritten and no missing market values are invented.

## Confirmed closing values

Two quoted holdings carried older monthly prices into the market holiday. Daily
chart history already had newer confirmed closes, so its ending NAV and monetary
profit differed from the holdings/summary. The shared closing-value reader now
covers the current month through today, as well as completed months. Current
explicit manual overrides and newer current quote dates retain precedence.
Future observations and prices older than seven days are not used; currency
conversion retains observed-price and valuation-date FX. Equivalent consumers
share one bounded request-local read, without a persistent private-data cache.

## Verification

The new-year posting and close-selection regressions passed, including closed
December balances, negative/zero adjustments, manual prices, newer quotes,
future prices, stale coverage and FX rebasing. The real production data evaluated
with corrected code produced all 970 valid daily values and linked returns, with
no missing per-asset points. The local database was updated from a fresh full
production snapshot only after proving that local manual investment/cash records
had no exclusive changes and preserving validated private backups of both targets.
The temporary local restore database was removed when activated.

Corrected local and production USD series matched point for point. The independent
read-only reporting audit reconciled NAV, profit, distribution, holding/native
currency identities, period returns and risk metrics in USD, EUR and BRL: 970
observations, available linked returns, 31 risk months, available benchmark and
zero holdings with unavailable monetary metrics. Private balances, positions,
credentials and detailed reports remain outside Git. Backup diagnostic files are
excluded from application TypeScript/ESLint checks to keep local/cloud inputs
consistent. Neon development remains unchanged at the user's request.
