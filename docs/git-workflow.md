# Git and release workflow

## Current workflow: one production branch

Victor requested on 31 December 2026 that GitHub keep only `main`. Work and tests
run locally on Docker PostgreSQL. Do not create cloud test projects, Preview
sites or another Neon development environment. Local disposable test schemas are
still required for write tests; they are not cloud environments.

Every existing remote branch must be an ancestor of consolidated `main` before
its reference is removed. Preserve merge history and authorship; do not squash,
force-push, rewrite history or delete an unmerged change. Private Git bundles
under ignored `backups/git-consolidation-2026-12-31/` preserve all pre-consolidation
refs, including local worktrees. Never commit or upload those bundles.

## Temporary deployment freeze while Neon is inaccessible

Vercel has one project, `my-portifolio`, one configured production domain and
production branch `main`. Preview branch tracking is disabled. Ignored Build
Step is temporarily **Don't build anything** (`exit 0`); `vercel.json` additionally
has `git.deploymentEnabled: false`. Existing production remains served. These
settings allow the expressly requested GitHub consolidation without deploying
code or executing production migrations while Neon is blocked.

Do not change this freeze or trigger a manual/CLI deployment until the current
real portfolio has been copied and verified and Victor approves the release.
The GitHub quote workflow is manual-only; do not accidentally restore the old
hourly schedule. The separate Neon hourly job must be inventoried when access
returns, before retiring development. Avoid duplicate production schedulers.

## Real portfolio transfer and preservation

The active local database contains the fictional portfolio. A verified PostgreSQL
archive of that local database was preserved on 31 December. Older real-portfolio
JSON exports exist (latest 20 December); these are not evidence of the current
Neon development state and do not include a full authentication/database copy.
Do not silently replace the demo with a stale export or mix the two portfolios.

When Neon becomes readable, export the intended development database once into
an ignored restricted-permission custom-format PostgreSQL archive. Restore into
a fresh separate local target, compare authentication/portfolio/transaction/cash/
quote/migration records, reconcile financial totals, then apply reviewed pending
migrations locally. Keep Neon development and its source credentials unchanged
until the copy is independently verified. Do not drop or reset a source database.

A Git push publishes code, not holdings. Establish the authoritative real data
copy and a separately verified production migration before production release.
Never replace production data with the fictional local portfolio.

## Release after verification

Run relevant tests, type checking, lint and one production build. Ensure no `.env`,
personal export, dump, credentials or original financial workbook is staged.
For the approved release, configure only `main` for automatic deployment, restore
Ignored Build Step to Only build production, and retain Preview branch tracking
Off. Production's existing migration/build command must use the intended direct
production connection. Recheck the target before any migration.

The site remains at http://localhost:3000 for local work, launched with
`./scripts/docker-local.sh start` or the installed Docker-only login service.
It never falls back to Neon. Stopping Docker or the site preserves the volume.
Do not remove the volume or reset the database.

## Historical notes

On 17 December, an authorized Vercel audit removed 55 legacy dev Preview
deployments and preserved all three production deployments. Those old deployment
URLs are historical versions/rollback targets, not independent portfolio databases.
On 31 December the dashboard showed only one project and one configured domain;
Fluid Compute was already enabled, CPU Standard (1 vCPU / 2 GB), Basic builds,
one queued build at a time, Node 24, and no deploy hooks. Preserve these settings
unless measured evidence warrants a change. The visible last-30-day report showed
3 function invocations and 1 second active CPU; it cannot establish the cause of
an older quota exhaustion. Default Preview/Development categories are supplied by
Vercel; leaving them unused does not itself execute functions.
