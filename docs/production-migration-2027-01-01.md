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
final removal of redundant databases/branch must be recorded below when completed.
Backups remain private files rather than active cloud environments.

Production schema migrated successfully. A batched, transactional upsert applied
22,320 rows across 48 application tables, with no deletes. The development branch
was not written. Runtime sequence alignment is checked separately so future quote
refresh inserts cannot collide with copied historical identifiers.

Validation passed: 25 targeted unit tests, TypeScript, ESLint, production build,
and the read-only cash/backup audit. The final bulk transfer was also rehearsed
against a separate Docker restoration of the original production snapshot.
