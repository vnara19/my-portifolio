# Local and production migration — 1 January 2027

The user approved replacing the fictional local portfolio with the authoritative
Neon development portfolio and publishing the current application to production.
Only GitHub main, one active local application database and one Neon production
branch are intended. Preview remains disabled. No cloud test was created.

## Preservation and reconciliation

Before writes, full PostgreSQL custom archives of development, production and
Docker demo were stored in ignored backups/real-portfolio-2027-01-01 with private
permissions, SHA-256 manifests and validated archive directories. Both cloud
archives were restored to fresh Docker targets. Every row of all 48 development
and 38 production tables matched the corresponding source fingerprint exactly.
No database reset, stale JSON import or synthetic quotes were used.

Development contains the authoritative user's 20 assets, 32 monthly snapshots,
296 positions, 102 investment transactions and 96 cash movements. Production
contains the same user's older history and a second independent account. The
first user's financial IDs in production are a subset of development; there are
no production-only financial rows to discard. Preserve the second account.

Both local restored copies migrated successfully to all 45 checked-in migrations.
The authoritative data were merged into the preserved production copy in one
local transaction. All 32 user-owned source tables and all 25 applicable tables
for the other account matched exactly; existing sessions were retained as a union.
The read-only cash audit verified historical funding, replayed balances without
negative-date issues, 94 purchases, two sales and zero pending deposits. The new
runtime read positions and validated a version-7 backup with all 102 transactions
and 96 cash movements. Private account identities, credentials, holdings and
financial totals are excluded from this public report.

## Resource controls

Neon production uses the original 0.25–2 CU autoscaling range and scales to zero
after five idle minutes. Keep pooling for runtime and direct connections for
migrations. Database and Vercel functions remain in São Paulo. No read replica,
paid upgrade or always-on compute was introduced. January usage reset; that view
cannot establish the detailed cause of December's transfer exhaustion.

Vercel Fluid Compute is enabled, Basic build machine is selected, and builds queue
one at a time. Production is main; Preview tracking is disabled. Retain the single
production URL and existing security protections. Default Vercel environment names
are built-ins, not additional deployed sites.

Visible quote checks retain the approved 30-minute interval and visibility gating.
Public symbols deduplicate across portfolios and share public quotes; ownership,
manual prices and financial records remain isolated. Request-scoped FX reuse
avoids repeated history reads. GitHub quote workflow is manual-only; the optional
Neon job schedule now requires explicit PORTFOLIO_ENABLE_SCHEDULED_QUOTES=true
instead of silently enabling another hourly poller. Analytics remains opt-in.
These controls reduce consumption; they cannot guarantee a free-plan allowance.

## Execution status

Local data reconciliation is complete. Remote transfer, release verification and
final cleanup are recorded below.
Backups remain private files rather than active cloud environments.

Production schema migrated successfully. A batched, transactional upsert applied
22,320 rows across 48 application tables, with no deletes. The development branch
was not written. Runtime sequence alignment is checked separately so future quote
refresh inserts cannot collide with copied historical identifiers.

Validation passed: 25 targeted unit tests, TypeScript, ESLint, production build,
and the read-only cash/backup audit. The final bulk transfer was also rehearsed
against a separate Docker restoration of the original production snapshot.


## Completed release and cleanup

Vercel deployed main commit 4fc8367 successfully in 2 minutes 24 seconds and
promoted it to the existing production domain. The updated sign-in page is live.
Both the fictional local database and the three temporary rehearsal databases
were removed after validation. The verified real database is the sole active local
application database, portfolio_local. Both local environment files now point to
Docker; the macOS site service was restarted. No local launcher depends on Neon.

The user subsequently explicitly requested deleting the second account and keeping
only their identified owner. That account's dependent rows were removed in reverse
foreign-key order in a transaction in each target. The owner retained all 102
investment transactions, 96 cash movements, 20 assets and 32 monthly snapshots.
A fresh comparison verified all 47 comparable application tables plus all 45
migration names/checksums. Runtime OAuth resource metadata is origin-specific and
is intentionally compared separately, not copied over another site's audience.

The user declined the final irreversible deletion of Neon development. Its delete
dialog was cancelled and the branch remains unchanged as an unused retained source.
Production is the only published application environment; GitHub still has main only.
Default Vercel Preview/Development category names are built-ins, with Preview
tracking Off. Historical deployment aliases refer to the same production project.
Private PostgreSQL archives remain available; they are not active environments.

The ignored-build script was tested against documentation-only changes, missing
history, manual same-commit redeploys, test-only pushes, deployment configuration,
and an application change followed by a documentation commit. It uses the last
successful deployment SHA, not merely HEAD's parent, so several pending commits
cannot hide an unpublished app change. Missing history conservatively builds.

The visible quote lifecycle remains exactly the approved 30-minute checks while
the application is visible, plus opening/visibility checks. Closing all application
tabs does not create an unattended 30-minute job. Local and production data are
independent after this verified transfer; future edits do not auto-synchronize.
