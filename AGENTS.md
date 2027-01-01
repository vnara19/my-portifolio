# Project instructions

## Current user override (1 January 2027)

Use only GitHub `main`, local Docker development and one Vercel/Neon production.
The user explicitly authorized publishing the current application, copying the
real portfolio from Neon development to local and production, optimizing settings,
and retiring fictional/local temporary databases after verified backups and
reconciliation. The user subsequently requested removal of the other account;
only the explicitly identified owner remains in local and production. Keep Neon
development unchanged: the user declined its final deletion on 1 January.
Never seed the demo into production.
Cloud Preview tracking remains Off. No cloud test environment is needed.
See docs/production-migration-2027-01-01.md for execution status and evidence.
This supersedes the December deployment freeze and older environment rules below.

My portfolio is Victor's personal investment application. Work in English for
source comments, interface copy, current documentation and new commit messages.
Preserve proper names such as Tesouro Direto, Selic, CDI, IPCA and exchange tickers.

## Scope and references

The active product has Overview, Positions, Quotes and Settings. Family expenses,
payroll/income and the separate pension dashboard are retired. Do not reintroduce
these areas or a sidebar without a new user request. Do not build salary tracking
or a TradingView redesign as part of the English-language transition.

Read [current specification](.ai/specs/099-english-investment-workspace.md),
[architecture](docs/architecture.md) and [Git workflow](docs/git-workflow.md).
Older `.ai/context` notes and specifications are an archive of the original
collaborator's project. They may describe accounts and deployments that are no
longer the source of truth. Do not act on archived account identifiers.

## Environments and authorization

- Repository: `vnara19/my-portifolio`.
- Local testing: Docker PostgreSQL is authorized from 24 December 2026. Until a verified copy is restored, retain Neon `development` unchanged; no Preview deployment is needed.
- `main`: Vercel Production and Neon `production`.
- Workflow clarified on 17 December 2026: retain both Neon branches to isolate
  local testing from production. Keep only the production website on Vercel;
  do not merge/delete Neon development. The later 24 December request authorizes Docker PostgreSQL for local development.
  Publishing code does not copy test portfolio transactions into production.
- Current user workflow (2 December 2026): implement, verify and commit locally. Do not automatically publish Vercel Preview deployments. Production remains a separately approved manual release.
- Data entered in the Vercel test environment is real user data. Preserve all holdings, transactions, authentication records and backups. Never reset, reseed, replace or delete it for testing.
- Keep checks proportional to the change; avoid redundant builds and repeated broad test runs.
- Workflow confirmed on 10 December 2026: the user owns visual/manual UI testing.
  The agent owns relevant backend, FX, financial calculation, statistics and metric
  tests. Minimize Codex usage with targeted reads and checks; do not run browser
  visual verification unless requested. Push completed changes to the working GitHub
  branch when requested; production releases still require separate approval.
- Require explicit approval before publishing a reviewed change to `main` or
  applying production migrations. Approval for a Preview does not approve release.
- Store credentials only in ignored local files or service secrets. Never print,
  version or upload `.env`, auth tokens or personal financial backups.
- Browser/integration tests that write must use an isolated test schema/database.

## Compatibility

English labels must not rename stored taxonomy values, API/provider field names,
backup format identifiers or existing routes without a separate migration plan.
Use `src/lib/english-labels.ts` at display boundaries. Preserve free-form names.
Recognize both English and legacy generated transaction-note markers.

Keep financial precision and BRL/USD currency semantics unchanged. Display English
number/date formatting while accepting legacy Brazilian decimal input. Market
rules and business-day calendars still follow the asset's country.

Do not edit historical SQL migrations or the source spreadsheet. Keep archived
history and authorship. Update current docs when implementation changes.

## Performance preferences

- Visible-page quote checks run every 30 minutes, permanently authorized by the
  user on 22 December 2026 to reduce Neon usage. Keep the opening/visibility checks
  and existing provider retry rules. Further freshness tradeoffs require agreement. Neon must retain its original 0.25–2 CU autoscaling range, as clarified by the user on 3 December.

## Interface

Before changing UI, read [style guide](docs/style-guide.md). Reuse shared primitives,
metric cards, badges, filters and page controls. Preserve the dark theme, accessible
focus/hover/disabled states, mobile safe areas, zoom and reduced-motion support.
Use `tailwind-variants` for shared atomic variants. Do not add development narration,
roadmaps or implementation details to the product UI.

## Checks

Run appropriate lint/type checks, relevant tests and a production build before
publishing a Preview. Verify the requested rendered behavior when UI changes.
Use isolated test data for any verification that writes; preserve real Preview data.
Changes to backup contracts require compatibility and restore validation.

Keep one root `CLAUDE.md`; use `AGENTS.md` for any future local instructions.

## Next.js

Read the relevant guides in `node_modules/next/dist/docs/` before changing framework
code. This repository uses Next.js 16; do not assume older APIs or conventions.

## Continuity across new chats

- This checkout is the active Portfolio codebase on `main` after consolidation.
  A fresh chat should continue here; do not switch to the older sibling checkout
  `../my-portifolio` or treat that copy's graph as current.
- Preserve real local/development and production holdings, purchases, sales,
  accounts, balances, authentication records and backups. Never reset, reseed,
  delete or rewrite user data unless the user specifically requests that operation.
  Verified automatic quote/FX refresh and normal valuation recalculation remain
  enabled. Financial tests that write use disposable isolated schemas only.
- The user does visual testing. The agent performs targeted backend, FX,
  calculation, statistics and metric checks. Minimize redundant reads and tests.
- Before exploring code relationships, use the local Graphify map first:
  `./scripts/graphify-local.sh query "relevant English symbols"` (1,000-token target; output capped at 4,000 characters).
  Read only the relevant source files afterward; the graph is a navigation aid,
  not proof that a calculation is correct or a record of this conversation.
- Build/update the map with `./scripts/graphify-local.sh update` after relevant
  code changes or if stale. This uses deterministic code extraction and disables
  LLM community labeling. Do not run costly semantic extraction or rebuild the
  entire graph for every question. Keep secrets, databases and personal exports
  excluded by `.graphifyignore`; do not commit generated graph output.
- Runtime and manual testing: `./scripts/docker-local.sh start` selects Docker explicitly; `./scripts/start-local.sh` retains the configured environment. Browser localhost:3000.
  Graph viewer: `./scripts/graphify-local.sh serve`, localhost:8766/graph.html.
- For financial changes, consult the relevant sections of
  `docs/performance-methodology.md`, `docs/reporting-currency-validation.md`, and
  `docs/us-treasury-market-audit.md`. USD/EUR/BRL reporting uses dated acquisition
  FX, dated current FX and the shared benchmark conventions. Treat missing data
  as unavailable rather than inventing quotes, returns or distributions.
- Completed work is pushed to the working GitHub branch. Production release,
  destructive migrations and environment deletion require specific authorization.
