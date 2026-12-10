# Free-tier operations review — 2 December 2026

## Applied service configuration

- Vercel remains Hobby, Fluid Compute enabled. The team is blocked for active CPU
  overage, not database storage. The authenticated API still accepts project
  settings while paused; it reports unpause at 31 December 2026, 01:23:15 UTC.
- Vercel default function region changed from iad1 to gru1 to match the Neon
  database in São Paulo. Repository region was already gru1. This governs future
  deployments; existing builds are not redeployed by a settings change.
- Vercel Ignored Build Step is `test "$VERCEL_ENV" != "production"`: non-production
  Git builds are skipped. Repository `git.deploymentEnabled: false` also disables
  automatic Git deployments when this configuration reaches Git. Approved manual
  production deployment remains possible after the team is unblocked.
- Both Neon production and development primary computes now autoscale from 0.25
  to 0.5 CU, previously 0.25 to 2 CU. Confirmed saved in the console. Five-minute
  scale-to-zero was already enabled and remains enabled. Lowering the maximum is
  a consumption ceiling, not a claim of 75% lower actual use; heavy queries may
  run slower under load, and the change is reversible.
- No extra branch, replica, paid plan, paid security add-on, scheduler or account
  was created. No user/portfolio/transaction/history was removed.

## Application optimizations

- Disable Next.js speculative prefetch for private workspace navigation and
  holding/history links. Main navigation previously forced full-route prefetch,
  including dynamic portfolio calculations. Routes are still loaded on click.
- User clarification on 3 December: visible-page opening checks remain every
  five minutes, prioritizing fresh data. The temporary fifteen-minute interval
  was reverted. Initial opening and manual quote workflows remain available;
  individual provider freshness and failure-backoff rules still apply.
- Deduplicate monthly-position reads by date value within one authenticated React
  server render. No private balances are cached across requests or users.
- Financial formulas, historical FX, user isolation, login and safety checks are
  unchanged. Do not solve CPU pressure by publicly caching authenticated pages.

## Confirmed security and usage observations

- Neon Free console: 100 compute hours and 1 GB storage per project, 10 branches.
  The existing project has two branches and approximately 82 MB total storage.
  Console compute observations were about 1.63 CU-hours since 1 December, with
  delayed usage reporting. Neon was not shown as quota-exhausted.
- Neon production and development remain separate. Only one administrative
  organization member and no pending invitations were visible.
- IP allowlisting, VPC access and protected branches are unavailable on this Free
  plan. Public endpoint access requires credentials; disabling it would break the
  app. Network access was not widened or authentication weakened.
- Vercel deployment authentication remains `all_except_custom_domains`; directory
  listing is disabled. App routes verify server-side sessions and user ownership;
  CSRF/origin checks, database rate limits, CSP, secure headers, strong password
  policy and private/no-store responses remain intact. Credentials stay ignored.
- Administrative MFA was not independently confirmed or configured. Enable it
  through the account owner’s security setup; never share admin credentials with
  demo users. A separate restricted application DB role is a future hardening
  task requiring coordinated credential rollout, not a silent password rotation.
- No active Vercel cron is configured. GitHub quote workflow is manual-only. The
  legacy Neon function schedule exists in source but no deployed scheduler was
  confirmed; source configuration alone does not establish a running job.

## Local workflow and remaining limits

Local Next.js avoids Vercel runtime CPU, but the current local `.env` connects to
Neon development: it still consumes Neon compute and transfer. To avoid both,
use the existing loopback-only `compose.yaml` PostgreSQL setup with a separately
configured local environment and a controlled backup import. Docker/PostgreSQL
executables are not installed/available here; a fully local database was not
started and the current data connection was not silently replaced.

Keep production data, development data and a future local copy separate. Do not
delete development until the migration/backup and account plan are reviewed.
Deleting idle login accounts saves little CPU; visits, repeated calculations,
refresh polling and database active time matter more. Stop local testing/close
portfolio tabs when done so the cloud DB can sleep.

The Vercel pause prevents hosting/deploying the optimized build and measuring its
actual Vercel CPU improvement. Code is verified locally; project configuration and
Neon settings were changed now. No configuration change erases consumed CPU or
unblocks the team early. Unpause timing is the service’s current report, not a
promised SLA. Re-measure real traffic and route CPU after the approved release.

## Validation

352 unit tests, targeted lint and the local production build (including TypeScript)
passed. Browser verification confirmed Positions values and Analysis navigation
without console errors. The temporary app tab was closed after review to avoid
background refresh activity. No artificial financial writes
or production migrations are needed for these changes.

References:
- https://vercel.com/docs/functions/usage-and-pricing
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/project-configuration/git-configuration
- https://neon.com/docs/introduction/scale-to-zero
- https://neon.com/blog/how-to-make-the-most-of-neons-free-plan

## User clarification — 3 December 2026

Restored and verified both Neon computes at 0.25–2 CU. Five-minute automatic
quote checks are restored in the local build. The user prioritizes freshness and
performance; do not reduce these to save quota without agreeing on the tradeoff.
The earlier 0.5 CU ceiling and fifteen-minute interval are superseded. No database
region was moved: it remains in São Paulo. Vercel region configuration concerns
future application functions, not a database migration.

## Local reliability — 10 December 2026

Local Node address-selection attempts allow 1 second instead of the default
250 ms; measured database handshakes took about 320 ms. Production is unchanged.
Read groups on interactive transactions now run sequentially on their single
PostgreSQL connection; independent pool reads remain concurrent. Quote failure
notifications are replaced and dismissed after a verified successful run.
Distribution SVG coordinates use stable rendering precision to avoid server/client
floating-point hydration differences; financial values retain full precision.
The audit observed a previous Tesouro provider timeout followed by a successful
nine-quote run at 19:44 UTC. This is a point-in-time check, not an availability
guarantee. Five-minute visible-page checks and provider error reporting remain.
Validation: 425 unit tests, TypeScript, lint and read-only database checks passed.
