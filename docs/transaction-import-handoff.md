# Transaction import review handoff — 26 December 2026

## Pause requested by Victor

Stop implementation and testing. Victor is closing VS Code and will continue in
ChatGPT with the integrated browser. Resume this checkout on feat/reporting-currency,
not the older sibling checkout. No production release is authorized. The local
application server, isolated browser and test server were stopped on pause.

## Agreed product behavior

- Download and example have exactly Symbol, Side, Qty, Fill Price, Commission,
  Closing Time, Notes. Notes contains user notes only; never JSON, accounts,
  generated purchase descriptions or other internal metadata.
- Listed stocks/funds use EXCHANGE:TICKER, without MARKET or provider suffixes in
  the public file. Examples: NASDAQ:AAPL, NYSEARCA:VOO, B3:PETR4, XETRA:SAP.
- Other identities stay CRYPTO:BTCUSD, $CASH:USD, TESOURO:<instrument>,
  FIXED:<short name plus one maturity>, BOND:<ISIN>.
- Missing identity or contract data must be completed/matched in preview or the
  affected rows removed. Never invent exchange, currency, maturity or interest.
- Exchange/Bolsa returns as a visible default Position column. It is the listing
  venue; the app does not record broker execution venues. Nonlisted origins may
  show Cash, Crypto, Tesouro Direto or US Treasury; other unlisted debt stays
  unavailable instead of receiving an invented venue.
- Replace Full Transaction History is visible even before choosing a file.
  Unchecked means append. A checked replacement still needs review and explicit
  final acknowledgment. No writes from review; failed batches roll back fully.

## Current work saved as WIP

The prior completed commit was 3d1fddb. Changes after it implement canonical
listing venues, cached public listing identity lookup, exchange-qualified files,
restored default column preferences and the isolated headed browser review.
These changes are not a production-ready release yet.

New reference identity files:
- src/modules/quotes/domain/listing-venue.ts
- src/modules/quotes/application/listing-identity.ts

Known provider suffixes map deterministically to listing venues. Unsuffixed US
symbols resolve through Yahoo reference metadata, cached for a day (not quote
prices). A real read-only check returned AAPL=NASDAQ, VOO=NYSEARCA, BND=NASDAQ,
O=NYSE. Price refresh remains 30 minutes. No Neon or Vercel testing is allowed.
Unknown venue is pending/rejected; never silently replaced with MARKET.

Position preferences now read legacy arrays by adding Exchange once; newly saved
preferences use {version:2,columns:[...]}, allowing a later explicit hide to persist.
This changes private UI preferences only, with no SQL migration or backup changes.

The upload grouping was changed to a Map to avoid repeatedly scanning all rows.
Wrong manually matched exchange is rejected by fileListingIssue. Latest small
edits normalize exchange aliases/case in compact input; recheck them when resuming.

## Verification already performed

- 40 targeted unit tests passed (CSV/XLSX, symbols, fees, column preferences,
  translated columns and financial projections). Later small alias/UI edits need
  a final rerun. Type checking and targeted lint passed before those last edits.
- scripts/test-transaction-import.ts passed against a disposable loopback Docker
  schema: review rollback, proofs, append/replacement, insufficient cash,
  overselling, ownership isolation, all asset families, coupons, partial sales,
  maturities, exact own-history replacement and third-currency exchange fees.
- The current WIP has not received a final production build. Do not claim it has.

## Visible browser run and exact resume point

scripts/test-transaction-browser.ts creates a unique upload_browser_<timestamp>
schema, applies existing migrations, creates a disposable account, launches a
separate Next server at http://127.0.0.1:3011 and uses a temporary browser profile.
It refuses non-loopback DBs and ports other than Docker 5433. It cleans its own
schema/server/browser in finally. It never writes to the actual local portfolio.

Google Chrome is not installed. Brave is installed at
/Applications/Brave Browser.app/Contents/MacOS/Brave Browser. The script uses it
headed through Playwright. Victor now prefers the integrated browser in the next
chat; adapt the isolated fixture/server lifecycle as needed to allow that browser.
Do not use the real localhost:3000 portfolio for write tests.

Latest run passed 14 browser checks:
1. replacement checkbox present before file selection, append default;
2. compact phone chooser and no Browse-word wrapping;
3. malformed CSV headers;
4. negative amount;
5. future date;
6. missing date;
7. unknown movement;
8. unknown asset/exchange requires completion;
9. manually matching the wrong exchange is rejected;
10. new asset without exchange stays pending;
11. bond without contract opens the completion form;
12. owned bare ticker resolves verified B3 identity;
13. insufficient cash rolls back;
14. overselling is rejected.

The run stopped at the first valid append confirmation: the import dialog
vanished before the assertion could find its success text. Investigate whether
router.refresh / the empty-to-populated workspace remount closes the dialog after
a successful save. Verify the isolated DB result and user feedback. This is not
proven to be a financial calculation bug. The script cleaned up and exited.

Remaining browser steps in the script (not passed yet): actual CSV download through
the modal, file content/name, append persistence, stock purchase, re-upload of the
actual file with full replacement, XLSX success/formula rejection. Also add the
example download/upload through UI, bond/fixed-income details and missing maturity
validation, excluded rows/groups, cancel behavior, wrong currency, missing fee,
file size/row boundaries, duplicate append semantics and final Exchange column.
Cross-check every claimed scenario against actual results; do not promise 100%
coverage of every possible external file.

Local ignored artifacts (fixture data only):
- artifacts/transaction-review/results.json
- artifacts/transaction-review/server.log
- artifacts/transaction-review/01-upload-desktop.png
- artifacts/transaction-review/02-upload-phone.png
- artifacts/transaction-review/03-unknown-asset.png
- artifacts/transaction-review/04-bond-details-required.png
- artifacts/transaction-review/05-insufficient-cash.png

## Commands and safety

Pinned runtime is ../bin/node and ../bin/pnpm, with PATH="$PWD/../bin:$PATH".
Docker DB is localhost:5433, configured in ignored .env.docker. Never print its
credentials. Never reset/reseed the actual development portfolio, Neon or auth.

Targeted integration:
DOTENV_CONFIG_PATH=.env.docker ../bin/node --import tsx scripts/test-transaction-import.ts

Headed browser script (requires authorized localhost/network/native process access):
DOTENV_CONFIG_PATH=.env.docker ../bin/node --import tsx scripts/test-transaction-browser.ts

Normal development can later restart with ./scripts/docker-local.sh start.
Graphify needs another incremental update after the final edits. Generated custom
Next dist paths were removed from tsconfig.json before saving; do not commit them.
