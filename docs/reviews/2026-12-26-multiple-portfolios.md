# Multiple portfolios and portfolio editing — local verification

Implemented in the current development checkout. The migration was applied only to the loopback Docker database. Neon and Vercel were not changed.

## Behavior

- Each user can keep one or two named portfolios. The header supports switching, manual creation, copying, editing and confirmed deletion; it keeps at least one portfolio.
- The green logo links to Overview. New registrations supply the initial portfolio name.
- The edit dialog saves name, reporting currency, enabled currencies, benchmark and risk-free rate atomically. Currency usage is queried only when opening the editor. Existing investments and cash history prevent disabling their currency. A stale editor cannot save into a different selected portfolio.
- Account settings contain Language, MCP Connections and Account Settings, in that order, with separated panels. Language is global; financial preferences and MCP authorizations retain their portfolio scope.
- Thirteen financial tables are scoped by both owner and portfolio, including database-level parent/child constraints. Copies remap financial IDs and receipt references without inheriting MCP grants.
- Portfolio switching remounts notification UI. Pending payments and confirmations are read through the portfolio-scoped database.
- A single Country column and filter replace Market/Country. It uses recorded issuer country, falling back to the listing region. Cash uses United States, Europe or Brazil. Previously saved Market selections map to Country without duplicate columns.
- REIT and FII are separate products. Metric definitions appear on sortable headers; numeric cells no longer carry those explanations. Remaining performance labels and password guidance are translated.

## Verification

- TypeScript check: passed.
- ESLint: passed with no warnings.
- Unit suite: 603 passed, zero failed.
- Docker multi-portfolio integration: migration preservation, financial-copy references, ownership isolation, cross-portfolio FK rejection, two-portfolio limit (including concurrent creation), independent preferences, atomic invalid-edit rollback, stale-editor protection, scoped payment notifications and confirmed deletion passed.
- Docker import regression: dry-run rollback, signed confirmation, foreign ownership rejection, insufficient balance rollback, CDB, international bonds/coupons, Treasury, crypto, BRL/EUR securities, cash movements, taxes, dividends, conversions (including third-currency fees), append deduplication and exact full-history replacement passed. A preview token from one portfolio was rejected in another.
- Integrated browser: created and deleted disposable portfolios; verified global language and independent currencies/rates; copied all 27 fictional holdings; edited the disposable copy's name/currency/rate; verified persistence and the unchanged original; confirmed account-panel order and 24px separation, compact filters, header explanations, translations and picker layout.

## Data preservation and final state

A complete Docker backup was saved before the migration at `backups/before-multiple-portfolios-2026-12-26.dump`. The 13-table financial integrity comparison passed after migration. The original fictional portfolio retains 27 assets and USD/EUR/BRL cash. The browser test copy was deleted by its exact typed name. Disposable integration schemas clean themselves up; the original schema and backup remain.

The local site is left open on Positions with the original portfolio. Live third-party MCP/OAuth authorization was not exercised; no external connection was created. Production rollout remains separate and requires the new migration before deploying code.
