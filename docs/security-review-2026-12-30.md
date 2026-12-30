# Local security and onboarding review — 30 December 2026

## Scope and limits

Reviewed authentication, registration, portfolio ownership, browser request boundaries,
imports/exports, quote scheduling, tracked files and dependency advisories. Tests that
write used disposable Docker schemas; no real portfolio, Neon branch, Vercel project,
production migration or deployment was changed. This is a source and local runtime
review, not an external penetration test or a guarantee against every vulnerability.
Cloud administrator membership, MFA, secret stores, deployment logs and remote Git
history were not independently audited through authenticated cloud administration.

## Findings corrected

- The dependency audit reported nine advisory entries (four high, four moderate,
  one low). Patched cross-spawn 7.1.1, minimatch 11.0.25, semver 7.8.6/6.3.2,
  mysql2 3.25.0, es-toolkit 1.53.1 and ExcelJS dependencies uuid 11.1.1 and
  unzipper 0.12.5. The updated unzipper expects the optional S3 SDK at bundle time;
  its package was supplied for compatibility, without configuring S3 or adding
  any cloud requests. Final full dependency audit: zero known advisories.
- The retired reference strip still forced BTC into quote sync regardless of
  holdings. Only USD/EUR FX references remain mandatory; BTC follows held symbols.
  The display-only Selic target refresh was removed from page-opening and scheduled
  quote sync. CDI/IPCA valuation, Tesouro/Treasury prices, benchmark histories and
  dated FX remain intact. Historical reference records and schema are preserved.
- Registration now offers the benchmark, validates its identifier and requires BRL
  for CDI. The generic authentication update endpoint cannot bypass portfolio
  settings by changing this field. Existing clients omitting benchmark retain SP500.
- The original personal XLSM workbook was tracked. It was removed from the next
  commit tree and ignored, with its local bytes preserved. No Git history rewrite,
  remote push or visibility change was performed.

## Registration and portfolio creation

The interface has three steps: Account (name, email, password), Preferences
(language, portfolio currency, enabled currencies, optional complete annual
financial profile), and Portfolio (required name, benchmark and annual risk-free
rate). Back preserves entered fields; Continue validates the current step.
Server-side validation remains authoritative. Signup does not automatically sign
in. The existing database trigger creates exactly one empty initial portfolio
atomically with the account and copies its selected settings.

Isolated registration verified Portuguese locale, financial profile, EUR reporting,
three enabled currencies, CDI benchmark, portfolio name and 3.25% annual reference.
Portfolio tests verified independent settings, cross-portfolio isolation, invalid
currency rollback, deletion restricted to the confirmed owned portfolio, and the
concurrent two-portfolio limit. No schema migration was needed.

## Security boundaries verified

- Database-backed sessions, HttpOnly/Secure/SameSite cookies, password validation,
  immutable email and account login throttling remain enabled. Forged sessions
  cannot read private exports. Session cookie presence alone is not authorization.
- Scoped database access rejects cross-user reads/writes, foreign relations and
  ownership changes. Cookie/OAuth portfolio selectors are checked against ownership.
- Cross-origin JSON requests, mismatched hosts/media types, oversized/streamed
  bodies and deeply nested/prototype-key payloads are rejected by tested boundaries.
- Production CSP uses fresh nonces, ignores injected request nonces and omits
  unsafe-eval. Private responses are not shared-cacheable; frame embedding is denied.
- CSV formula escaping, exact transaction amounts, XLSX round trips and plain-value
  parsing remain covered. Imports require authenticated server validation and
  confirmation; formulas/macros are not evaluated. Backup tests reject forged shared
  quote history and preserve user ownership on round trip.
- OAuth/MCP checks cover explicit consent, read/write scopes, per-portfolio grants,
  revocation, expired/reused credentials, foreign assets and account-wide consent.
- Provider requests retain fixed integrations, response limits, same-origin HTTPS
  redirects, caching, due checks and failure backoff. Asset lookup remains intentional
  when adding an operation; exposure lookups are for held assets, not a market strip.

## Git privacy and release follow-up

GitHub's public repository metadata confirmed `visibility: public`. A scan of 475
locally available commits found no matches for the tested AWS/GitHub token and private
key patterns. Broader current-tree connection-string matches were documentation,
example or synthetic local-test values. Pattern scanning does not prove that no
other secret or private data exists. The workbook exists in the cached origin/main
snapshot and previous commits: excluding it now does not erase those copies.

Before release, decide whether to make the repository private and/or remove the
workbook from published history. History rewriting and changing repository visibility
need a separate explicit decision; rotate any credential later confirmed exposed.
No real credentials or financial backups were included in this report.

Email verification, password-reset delivery and two-factor authentication are not
configured. There is also an explicit duplicate-email response, which reveals whether
an email is registered; throttling limits attempts but does not remove that privacy
tradeoff. Prepare a verified mail/recovery flow and review MFA before unrestricted
public registration. These flows were not silently enabled, to avoid locking users out.
The existing 90-day session duration is unchanged and should be reviewed as part of
that access-policy decision.

## Evidence

- 69 targeted security/registration/transaction/quote unit tests passed.
- 15 spreadsheet/import-control tests passed after dependency updates.
- 8 final registration/quote-reference tests passed (including the added BTC case).
- Disposable multi-portfolio, authentication/MCP, ownership/backup/rate-limit and
  built production HTTP checks passed; each runner removed its disposable schema.
- Type checking, lint and production compilation passed. The initial compilation
  exposed unzipper's missing optional SDK; compilation passed after compatibility fix.
- Phone review confirmed centered navigation, smaller year capsules, 199px pension
  transaction records, no horizontal overflow at 390px, and aligned benchmark/rate
  fields with small help controls. No real settings were saved.

References: [OWASP digital identity guidance](https://devguide.owasp.org/en/04-design/02-web-app-checklist/06-digital-identity/),
[Better Auth security](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/reference/security.mdx),
[Better Auth rate limits](https://github.com/better-auth/better-auth/blob/main/docs/content/docs/concepts/rate-limit.mdx).

## Local follow-up: portfolio quote isolation and phone layout

Quote lists and refresh history now use positive holdings in the selected portfolio
month. Per-run status, failures and the inspected-notification marker are scoped
to that portfolio. Manual overrides remain isolated, including different overrides
for the same currency. The scheduler selects the latest month per portfolio, then
deduplicates public symbols across portfolios before consulting the shared cache.

The disposable multi-portfolio runner verifies separate quote visibility, mixed
success/failure isolation, distinct same-symbol manual overrides, one provider call
per distinct symbol across two portfolios, and no new provider call while fresh.
All checks passed. The final targeted suite passed 42 tests; type checking, lint
and production compilation passed. Phone inspection at 390px and 320px confirmed
three summary values in their original order without wrapping, a single cash row
with equal group spacing, and no page overflow. Re-clicking the active Positions
link returned the page to the top. Pension title editing was opened and cancelled
without saving real data. Internal detail-chart axes use compact phone formatting.

These changes are local. No Neon/Vercel configuration, published Git history or
repository visibility was changed. The release limitations above still apply.

The final built HTTP and disposable ownership review also passed: cross-user
reads/writes/relations were rejected, forged global quote imports rolled back,
backup ownership survived round trips, concurrent limits remained atomic, and
HTTP nonce/cookie/cache/origin/body-size protections passed.
