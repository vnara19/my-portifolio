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

## Authorized production release — 1 January 2027

Neon access returned and Victor explicitly approved copying the current real
portfolio from development to local Docker and production and publishing main.
See docs/production-migration-2027-01-01.md for backups, reconciliation and status.
The 31 December build freeze is historical and is lifted only for this verified
release. vercel.json permits main only; Preview tracking stays Off and Ignored
Build Step uses bash scripts/vercel-ignore-build.sh. It permits production only
and skips documentation/test-only pushes when the last successful deployment SHA
is available. Unknown histories and same-commit manual redeploys always build. GitHub quote workflow stays manual-only;
the optional Neon schedule is explicitly opt-in to avoid duplicate polling.

Development data were authoritative for the transfer. The user then explicitly
requested removal of the other account; local and production retain only the
identified owner. The final deletion of Neon development was declined, so preserve
that branch unchanged. It is not used by the local or production site. Never
overwrite production with demo data. Every
migration/copy requires a verified private backup and explicit target checks.
Retire redundant databases only after local/production comparison succeeds.

## Ongoing workflow

Develop and run tests on local Docker, commit reviewed source to main, then publish
the approved release to the single production site. Git pushes deploy code; they
do not synchronize local portfolio edits. Financial data changes entered locally
need a separately reconciled transfer to production. Keep one authoritative real
data source for each transfer; never attempt bidirectional automatic merging.
Keep credentials and financial dumps ignored and private. Use disposable local
schemas for write tests, then clean them up. No Neon test branch or Vercel Preview
is needed. Keep normal rollback deployments and private archive files; they are
not active duplicate databases.

The site remains at http://localhost:3000 and the Docker launcher never falls back
to Neon. Do not remove the persistent volume or reset financial data.
