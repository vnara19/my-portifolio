# Git and release workflow

Develop and verify locally. As requested on 2 December 2026, do not automatically
publish Preview deployments. The repository disables automatic Git deployments;
the Vercel project additionally skips non-production Git builds. Keep changes in
the working branch until reviewed. A manual Production release still requires
explicit user approval and validation; no release should bypass an account pause.

Workflow clarified on 17 December 2026: local application testing uses Neon
`development`, while the published application uses Neon `production`. Retain
both database branches. No separate local PostgreSQL or deployed Vercel Preview
is needed. The desired Vercel setup is one production website. Review any legacy
test project before removal and preserve its real data and production resources.
After local approval, release code and reviewed additive production migrations;
never copy test holdings, transactions or cash deposits over production data.

On 17 December, an authorized Vercel CLI audit found one project and removed its
55 legacy `dev` Preview deployments. All three production deployments and the
active production target were verified unchanged. Non-production builds remain
blocked; the repository also disables automatic Git deployments. No project was
resumed or published, and both Neon branches were retained.

Data entered in the Vercel test environment is real user data. Preserve holdings,
transactions, authentication records and backups. Never reset, reseed, replace or
delete this data for testing. Any tests that write must use an isolated test schema.
Keep checks proportional and avoid redundant builds or repeated broad test runs.

Local development from the repository folder, using the existing bundled runtime:

```sh
./scripts/start-local.sh
```

Open http://localhost:3000 and stop the server with Ctrl+C. Local execution uses
the configured environment/database; it does not automatically create an isolated
local database. Use the development connection and never production for testing.

Review `git diff`, stage only intended source changes, and commit locally. Publishing `main` remains a separate release requiring
user approval.
Never stage environment files or personal backups.

Legacy Preview deployments use the Neon `development` connection. Do not test
writes against production. New database migrations must be applied to development
before a schema-changing Preview is tested.

Publish reviewed changes to `main` only when the user explicitly approves release.
Approval to implement or Preview a feature does not imply approval to publish it.
Before release, compare both branches, preserve the quote schedule and enabled dev
Preview, verify migrations and ensure no secret or backup is staged.

`main` deploys production and applies committed migrations via the direct database
connection. Confirm the deployment reaches Ready and check health/runtime behavior.
Never rewrite old commit authorship or messages just to change their language.

Each commit should express a coherent change. Use `feat`, `fix`, `docs`, `refactor`,
`test`, `build` or `ci` as appropriate; mark breaking changes explicitly.

VS Code local workflow (10 December 2026): open `Portfolio.code-workspace`,
then choose Terminal → Run Task → Portfolio: Start Local. The task runs the
normal local development server in an integrated terminal using the pinned
runtime already present next to the checkout. It needs no active Codex chat.
Keep the terminal open while testing and use Control+C to stop the server.
No preview or production deployment is performed by this task.

## Low-usage local verification

Prefer local unit tests, mocked provider/database tests and server-rendered component
checks that do not access Neon or Vercel. Use the development database only when
an integration check genuinely requires PostgreSQL, with disposable isolated data
for writes. Run builds with a non-routable placeholder database URL when database
access is unnecessary. Opening the live localhost application still reads Neon;
local execution alone does not make those reads offline. Keep production and its
quotas out of routine local verification.

On 24 December 2026 the user authorized Docker PostgreSQL for local development.
This supersedes the earlier requirement to use Neon development for all local
execution. See `docs/local-docker.md`. Retain both Neon branches until a verified
copy is restored and a separate removal is approved. Docker setup does not itself
copy data, change production, or authorize deleting any source database.
