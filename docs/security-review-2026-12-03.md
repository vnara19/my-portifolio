# Local security review — 3 December 2026

Scope: application source, dependency advisories, user/data isolation, authentication,
request boundaries, browser policies, exports, third-party fetches and failures.
Production Vercel/Neon control panels were not changed or independently verified
in this review; production remains a separate release. No claim is made of
universal protection against compromise or phishing.

## Findings and changes

- Dependency scan initially reported Effect's template-literal ReDoS and
  cross-spawn's Windows batch argument injection. Pin the patched transitive
  versions (Effect 3.22.1, cross-spawn 7.1.0); also patch two development-only
  minimatch advisories to 11.0.8. The final full production/development dependency
  scan reported zero known advisories. This is not proof of no undisclosed bugs.
- JSON mutation origin checks previously compared host only when both Origin and
  Host were supplied. Compare full scheme/host origin against the request URL,
  also check Host when supplied, and require the exact JSON media type. Browser
  cross-site requests remain rejected. No cross-origin permissions were added.
- Quote logs confirmed one NOT_SAVED batch at 19:58–19:59, followed by completed
  updates at 20:13, 22:23 and 22:30. Earlier logs did not retain the underlying
  database exception, so a specific root cause cannot be established retrospectively.
  Add bounded transient database retries, idempotent committed-run checks and
  safe stage/code logging. Do not retry validation/constraint errors or refetch
  providers. Preserve last known values on failure and the five-minute cadence.

## Reviewed boundaries

- User-owned Prisma models add the authenticated owner to reads/writes; compound
  relational ownership constraints prevent cross-user foreign keys. Raw quote
  writes intentionally update shared public market data, not another user's trades.
- Password hashes/sessions are handled by Better Auth. Immutable email, required
  names, current-password confirmation, other-session revocation and database
  rate limits remain in force. Password policy remains the user's requested
  eight-character composition rule. There is no email verification mailer,
  passkey or two-factor flow configured; those were not silently enabled.
- CSP uses fresh nonces and strict-dynamic without production unsafe-eval;
  frame-ancestors/object-src/form-action plus DENY/nosniff/HSTS/referrer and
  permissions headers remain enabled. Private responses are not shared-cacheable.
  React escapes rendered user text; no application dangerouslySetInnerHTML found.
- Redirect targets stay within the application. Provider URLs are fixed by
  integrations; redirects remain HTTPS and same-origin, preventing credentials
  from following arbitrary provider redirect hosts. Provider payloads and JSON
  bodies have streamed byte/depth/prototype-key limits.
- CSV text neutralizes spreadsheet formulas and correctly quotes commas/newlines;
  exports require a session, per-user rate limit and no-store headers. The new
  migration export contains recorded transactions, not passwords or sessions.
- The reviewed dynamic backup SQL takes table names from a fixed specification
  and passes record IDs as parameters. Secrets use environment variables and are
  not part of tracked application source. Only .env.example is tracked.
- Production dev-sync is disabled. Public health reports liveness without
  exposing database configuration. Request logging avoids tokens and credentials.

References: https://top10.owasp.org/2025/ ,
https://github.com/advisories/GHSA-7589-6fvf-x4pw ,
https://github.com/advisories/GHSA-ghv9-86vm-4v8m .

## Limits and operational follow-up

This review covers the local code/build, not an external penetration test or
cloud-account audit. DNS/domain lookalikes, social engineering, compromised user
email/devices and cloud administrator accounts cannot be prevented by application
code alone. Administrator MFA, access membership and production logs should be
reviewed in the actual hosting/database accounts before release. Dependency
advisories and provider availability can change after this review.

## Verification evidence

The full unit suite passed (384 tests). This includes bounded retry/no-refetch, successful
commit replay protection, cross-origin/media-type checks, CSV precision/escaping,
recorded historical FX and daily flow-adjusted drawdowns. Drawdown replay against
941 stored observations passed for five windows in USD, EUR and BRL.
Isolated owner-boundary tests passed: cross-account read/write/foreign-key
attempts rejected, forged shared-quote import rolled back, backup round-trip
preserved ownership and concurrent rate counters stayed atomic and per-user.
Cloud administrative MFA was not established by these code tests.

Built HTTP checks also passed on disposable data: fresh CSP nonces and ignored
injected nonce, private/no-store caching, protected login cookies, forged sessions
rejected, cross-origin login denied, streamed body limits enforced, protected
export/catalog routes rejecting invalid sessions, and production dev-sync hidden.
Both disposable schemas were removed after the isolation/auth/HTTP checks.

Final local browser verification: transaction CSV downloaded successfully with
95 recorded rows and 11 columns; an independent CSV parser checked shape,
currency codes and finite numeric fields. The Drawdown All/1Y controls worked
and the page had no horizontal overflow at a 440 CSS-pixel viewport.
The local quotes indicator reported a successful update at 22:43 on 3 December.
The historical 19:58 persistence failure did not retain its underlying database
exception, so its original cause cannot be established from the old generic error.
