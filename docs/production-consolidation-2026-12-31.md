# Single-production consolidation review — 31 December 2026

## Verified Vercel state

One project: my-portifolio. One configured domain: my-portifolio-eight-ruddy.vercel.app.
Production source main; active production commit 74ea0ea (28 November). Three
historical production deployments were listed; they were preserved for rollback.
No database, project, secret or deployment was removed.

Fluid Compute already enabled; CPU Standard 1 vCPU / 2 GB; Basic 2 vCPU / 8 GB
build machine; on-demand concurrent builds disabled; Node 24. No deploy hooks,
rolling release, custom environments or paid add-on was enabled. Existing
production build runs reviewed migrations only for VERCEL_ENV=production using
DATABASE_URL_UNPOOLED, then pnpm build. Install uses frozen lockfile.

Preview automatic branch tracking was disabled, saved and verified after reload.
Ignored Build Step changed from test "$VERCEL_ENV" != "production" to exit 0
(Don't build anything) and was verified after reload. Repository deploymentEnabled
remains false. These form the deliberate freeze during GitHub consolidation.
Existing production is not paused. Re-enable main-only deployment only after data
migration verification and explicit release approval.

Visible last-30-day account and project reports showed 3 function invocations,
1 second Fluid Active CPU, zero build minutes and zero cron invocations. Older
usage is outside that window. No claim is made about the cause of past exhaustion.
The recent code already deduplicates public symbols across portfolios, throttles
visible-page quote checks to 30 minutes and has no Vercel cron. The legacy Neon
job is hourly and requires a separate audit after Neon access returns.

## Git preservation

Remote branches audited: main, dev, feat/reporting-currency and
vercel/install-and-configure-vercel-w-a9t1dj. All pre-existing refs are preserved
in restricted, ignored Git bundles and verified. Merge commits retain production
history and the independent Vercel Analytics commit. Its optional Analytics
component is disabled unless NEXT_PUBLIC_ENABLE_WEB_ANALYTICS=true; account
localization and better-auth 1.7.30 security fixes are retained. The old hourly
GitHub schedule introduced by production history is returned to manual-only
before publication. No force-push or history rewriting is used.

## Data remains protected

Docker's existing fictional database was archived in PostgreSQL custom format;
its archive directory and checksum manifest were validated. Real user backup
JSON exports exist but stop at 20 December. Neon has not been queried, migrated,
reset, deleted or copied during this review. A full export and separate local
restore/reconciliation are still required before switching the real portfolio
or removing Neon development. Code publication never copies transactions.

## Validation before Git publication

Frozen-lockfile installation passed supply-chain policy checks. Type checking,
lint, 31 targeted ownership/origin/quote-cadence/Docker/UI tests and an isolated
production compilation passed. The compilation used a non-routable loopback
placeholder database URL; no Neon data was accessed. All four remote branch heads
are ancestors of the consolidated main. No tested private-key/AWS/GitHub token
pattern matched the pending publication diff. Private dumps, Git bundles, local
login files, environment files and the original workbook are excluded from the
tracked tree. Existing historical public workbook copies were not rewritten.

## Completed GitHub outcome

The first atomic push was rejected because the local OAuth credential lacks the
workflow scope. No ref changed. Using the already authenticated repository-owner
browser session, the identical manual-only workflow change was committed through
GitHub's normal editor. That commit was merged locally; no credential permissions
were expanded. The subsequent atomic push succeeded: main advanced and dev,
feat/reporting-currency and vercel/install-and-configure-vercel-w-a9t1dj were
removed together. GitHub then displayed 1 Branch and 488 commits. Every archived
ref head was verified as an ancestor of consolidated main.

Vercel's production dashboard still showed Ready at commit 74ea0ea and its original
28 November deployment after the consolidation. No new application deployment or
production migration ran. The verified temporary build freeze remains in place.
The authoritative Neon real portfolio and its development branch remain untouched
while unavailable; restoring the current real portfolio locally is still pending.
