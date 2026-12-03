# Account settings and positions CSV — 3 December 2026

Settings no longer queries or displays import Versions. Import records and
historical backups are preserved. The email-change form and custom account-email
endpoint are removed; the authentication hook rejects email-changing requests.
Account Settings displays the saved name/email and retains password changes with
current-password confirmation and revocation of other sessions.

Registration now asks for an explicit name instead of deriving one from email.
The server trims and requires 1–100 characters. New passwords require 8–128
characters with uppercase, lowercase, a digit and a symbol. Existing password
hashes and sign-in compatibility are unchanged; no owner credentials were changed.

Data Backup now links to Export CSV. The authenticated endpoint exports all
current and closed positions in the latest reporting snapshot, using the account
reporting currency. Sixty columns include ISO dates, account, asset, product/class,
market, exchange, status, first purchase/maturity, precise quantity text,
allocation, native/reporting currency, value, unit/average price, cost basis,
unrealized/total/daily gains and percentages, annualized yield, quote dates,
price performance and available market risk statistics. Missing values are blank.

The serializer reuses the already audited position metrics and labels each
currency explicitly. CSV uses comma separators, decimal-point numbers, CRLF,
UTF-8 BOM, escaped quotes/newlines and formula-neutralized user text. It contains
position snapshots, not the transaction ledger, user credentials or sessions.
The legacy JSON backup endpoint/restore format is unchanged for compatibility;
its content is no longer the Settings download.

Validation: 372 unit tests passed; type/lint and production build passed. Known
CSV fixtures cover currency separation, dates, numeric signs, nulls, closed
positions, empty portfolios, Unicode/quotes/newlines and spreadsheet formula
escaping. The real authenticated browser download parsed successfully with
Python's independent CSV reader: 20 positions, 60 columns, including one closed
position. Anonymous download attempts were blocked with HTTP 401, including an
anonymous cross-site request (the session proxy rejects it before the handler).
Browser review confirmed Versions/Change Email absent, Data Backup casing,
saved name and updated password requirements. No real account data was changed
by these checks.

The isolated account integration also passed: immutable email across the removed
custom endpoint, built-in change-email and update-user; required nonblank name;
eight-character composition rule; compatibility with existing password hashes;
incorrect-current-password rejection; password change; other-session revocation;
and logout. All temporary users lived only in a disposable english099_* schema,
which was deleted after testing. No owner credentials or portfolio rows were
modified.

Test infrastructure notes: replaying legacy migrations into the disposable
schema failed on a missing historical enum, so the current schema was created
with db push instead. The pooled connection could not run the isolated adapter;
the successful run used a direct connection. A legacy test assertion assumed
email change had signed out every session; it was corrected to reflect that
password change keeps the current session while revoking other sessions. These
failed attempts were cleaned up and were not recorded as successful checks.


## 3 December: transaction export replaces positions snapshot in the UI

The Export CSV control now downloads recorded transaction history via
`/api/transactions/export`. It has 11 columns, with the six TradingView template
columns first, followed by Currency, Type, Amount, Asset and Account. The final
authenticated local download contained 95 rows and passed an independent CSV
shape/currency/numeric validation. Unknown commissions remain empty; automatic
accrual summaries are excluded and non-trade events are explicitly typed.
Importers may require column mapping; this is not a universal import format.
