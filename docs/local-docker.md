# Local PostgreSQL with Docker

Authorized on 24 December 2026 after the Neon transfer allowance was exhausted.
Docker runs PostgreSQL; Next.js stays on the host for fast editing and lower overhead.
No database engine rewrite or production change is required.

## Install once

Install and open Docker Desktop for Mac (Apple Silicon on this workstation).
A VS Code extension is optional and is not the container runtime. Complete Docker's
first-run steps yourself, then run these commands from this checkout:

```sh
./scripts/docker-local.sh prepare
./scripts/docker-local.sh up
```

`prepare` creates an ignored, permission-600 `.env.docker` with a random password.
It does not overwrite `.env` or `.env.local`. The dedicated Compose project uses
loopback port 5433 and a persistent named volume. PostgreSQL is capped at one CPU
and 512 MiB of container memory; Docker Desktop's Linux VM has additional overhead.
It does not restart automatically on login. Stop it when not needed:

```sh
./scripts/docker-local.sh status
./scripts/docker-local.sh stop
```

Do not run `docker compose down --volumes`, delete the volume, or use database reset
commands. Stopping containers preserves their data. A volume is not itself a backup.

## Bring the existing portfolio across

Starting Docker creates an empty database, not a copy of Neon. A complete copy
requires a readable source or an existing PostgreSQL dump. While Neon compute is
suspended, do not repeatedly retry exports or invent missing records. Prepare the
container now and export once access is restored. A CSV is not a full database dump.

The eventual transfer procedure is:

1. Verify the source is the intended Neon development branch, not production.
2. Export a full custom-format `pg_dump`, including authentication, portfolio data,
   quote history and migration records; store it under ignored `backups/` with
   restricted permissions. Never put a connection URL in command arguments or logs.
3. Restore with compatible PostgreSQL client tools into a verified empty local
   target, using no-owner/no-ACL options. Do not clear an existing local portfolio.
   Inspect source extensions and roles before restoration; verify compatibility
   rather than skipping restore errors.
4. Compare source/export and restored row counts, holdings, cash, receipts and
   migration state. Retain the source and dump; do not delete the Neon branch.
5. Deploy pending reviewed migrations against the loopback target only if needed:
   `./scripts/docker-local.sh migrate`. This command never resets or seeds data.
6. Launch with `./scripts/docker-local.sh start` and validate sign-in and balances.

Do not use `migrate` to recreate a missing portfolio. It creates schema only. An
empty local database can be used for separately identified test accounts while
waiting for a source export, but it does not contain Victor's existing portfolio.

## Run the copied portfolio

```sh
./scripts/docker-local.sh start
```

The wrapper requires Docker and the migration table, injects only the dedicated
loopback DATABASE_URL and fails without falling back to Neon. Existing local auth
secrets and provider configuration remain in their current environment files.
`./scripts/start-local.sh` alone still uses the original configured database; use
the Docker wrapper for offline database development. The browser remains at
http://localhost:3000. Quote providers still require internet, but local database
traffic does not consume Neon or Vercel quotas.

Production remains on its separately configured database. Git pushes and code
releases never synchronize local portfolio transactions into production. Decide
which environment holds the authoritative real portfolio before entering new
real transactions in both places.

## Temporary fictional development portfolio

```sh
./scripts/docker-local.sh demo
./scripts/docker-local.sh start
```

The explicitly requested demo uses `demo@portfolio.test`, normal Better Auth login
and a random password stored only in ignored `backups/local-demo-login.json`.
The script refuses a database with any other account and validates the loopback
connection. It creates 27 fictional holdings spanning current supported product
families, 36 monthly snapshots, synthetic daily prices/rates labeled `local-demo`
and native USD/EUR/BRL deposits, recurring buys, sales, dividends, coupons,
withdrawals, fees and conversions. It never imports Victor's portfolio. Demo prices,
quantities, identifiers and returns are fixtures, not investment information.
Normal provider updates may subsequently replace current quotes.

Re-running `demo` validates cash but does not reset or overwrite an existing demo
portfolio. All acquisition/cash fixtures use the existing financial schemas,
canonical transaction-note formats and cash replay checks. VS Code's
`Portfolio: Start Local` task now uses the Docker wrapper; the existing
`Portfolio: Open Local Browser` launch configuration opens localhost:3000.
Do not overwrite this volume with a future Neon restore: use a fresh target and
validate the real copy separately so that demo transactions cannot be mixed in.

Docker startup uses Next.js 16's default Turbopack compiler and a separate
`.next-docker` development cache. This avoids the repeated Webpack module-factory
failure observed when opening multiple local routes. The non-Docker launcher
retains its previous Webpack default; production build configuration is unchanged.

The chart-complete v2 fixtures reconcile fixed-income monetary quantities and
rounded monthly accruals to their closing balances. CDI observations are limited
to Brazilian business days and have an explicit coverage window. Fixture quote
registry entries defer automatic provider replacement so real prices cannot be
mixed into a synthetic history; this does not change application refresh rules
or prevent verification of newly added symbols. The read-only audit is:

```sh
# Run with the Docker environment selected by the script itself.
node --import tsx scripts/audit-local-demo.ts
```

The audit requires complete daily NAV/TWR and per-asset histories, available
monetary profit, cash history and positive recorded dividends for every chart
period in USD, EUR and BRL. The initial incomplete demo was saved as an ignored
PostgreSQL dump before the authorized upgrade. The upgrade refuses extra user
transactions and does not touch authentication records or any remote database.

Validation on 24 December 2026: 1,089/1,089 daily NAV and TWR points were available
in each reporting currency, with no missing per-asset histories. The example has
132 purchases, eight sales, 108 dividends and 30 coupons across 36 months. Cash and
dividend series passed all six standard chart periods. The optional
`scripts/audit-local-demo-risk.ts` also checked the normal public S&P 500 provider,
36 monthly returns and finite beta, Sharpe and Sortino values in all three
currencies. It requires internet for the public benchmark but never reads Neon.

## Background site on macOS

Docker Desktop runs the database, not the Next.js website. To keep the website
independent of a terminal or chat, install the per-user background launcher once:

```sh
../bin/node scripts/docker-site-service.mjs install
```

The macOS login service starts the guarded Docker launcher, retries every 30
seconds after a failure (including Docker being closed), and starts again on login.
Open Docker Desktop and then http://localhost:3000; allow the initial compile to
finish. No terminal or Codex session is required. This is a local development
server, available only on loopback. It never falls back to Neon or runs migrations.
Logs: `~/Library/Logs/Portfolio/site.log` and `site-error.log`.
Use `../bin/node scripts/docker-site-service.mjs status` to inspect it or `stop`
to stop the background site. Run `install` to enable it again. Stop this service
before starting a second foreground server on port 3000. No database or volume is
removed when stopping the site.

## Single-production transition (31 December 2026)

The user now wants local development and one production cloud environment only.
This supersedes keeping Neon development indefinitely, but does not authorize
removing it before the real portfolio has been exported and reconciled. The current
Docker database is preserved in ignored before-single-production-2026-12-31.dump
with a SHA-256 manifest and validated PostgreSQL archive directory. It remains
fictional data. Real JSON exports stop at 20 December and are incomplete as a full
authentication/database migration. A fresh export from Neon is still required.

The source and local copy are never reset by Git consolidation or a code release.
Do not equate pushing main with syncing transactions. See docs/git-workflow.md
for the temporary Vercel build freeze and the subsequent release gates.

## Active real portfolio — 1 January 2027

The active Docker database now contains the verified real portfolio copied from
Neon development and reconciled with production. The fictional database and all
migration rehearsal databases were removed after complete private backups. Only
one local application database remains; both .env and .env.docker target loopback.
The background site was restarted. Sign in using the real account credentials.

The user separately authorized removing the other production account, and the
same cleanup was applied locally. Only the identified owner remains. Local and
production financial records matched after cleanup. They are independent copies:
new local transactions are not automatically uploaded to production. Authentication
resource identifiers differ by origin, as required for localhost versus HTTPS.
Neon development is retained unchanged at the user's final confirmation choice;
no local launcher or production deployment uses its connection.
