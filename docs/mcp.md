# Portfolio MCP

Settings orders Language, Financial Profile, MCP Connections and Account Settings.
MCP Connections is account-wide. It provides the endpoint, authorized clients and last use.
The endpoint is always available without an enable/disable step. Each chatbot
must still complete OAuth sign-in and explicit consent before accessing data.
Revoke removes that client's consent and revokes its refresh/access records.

## Connect

1. Start the normal local application with `./scripts/start-local.sh`.
2. Copy the production link from Settings → MCP Connections for a cloud client.
   For a local MCP client, use `http://localhost:3000/api/mcp`.
3. Add that URL to a local MCP client that supports HTTP OAuth, then sign in and
   approve the requested read-only or Read & Trade access. The app displays the client identifier and callback
   destination; client-supplied names are not verification badges.
4. Check Authorized connections and last use. Revoke the connection when finished.

The local server must remain running. A cloud client cannot reach the user's
localhost directly. ChatGPT requires a publicly reachable HTTPS endpoint or a
Secure MCP Tunnel; configuring an external tunnel is a separate connection step.
Once the application is released to production, its HTTPS `/api/mcp` endpoint runs
on the hosted server, without needing the user's Mac to remain open. No tunnel,
production deployment or external chatbot connection is created automatically.
The canonical resource defaults to the application's configured origin;
`MCP_SERVER_URL` can explicitly set its full URL. It must match the OAuth resource
and request host. A public local tunnel also requires matching auth origin and
trusted-host configuration; never put access tokens in URLs.

## Data and limits

The read-only tools expose portfolio value/gains/native cash, current
positions, bounded transaction history, and actual income versus pending bond
receipts. They reuse the existing USD/EUR/BRL calculations and stored quotations;
Read-only calls do not refresh market providers, roll over months or create trades,
dividends, deposits, conversions or confirmations. Optional trade access is described below. Missing financial data remains
null. A result includes its reporting currency/valuation date or retrieval time;
retrieval time does not mean every market quote is real-time. Histories are bounded
to 200 records; narrow the date range when the result says it is truncated.

## Authorization

Better Auth 1.7.30 supplies OAuth 2.1, PKCE S256, resource-bound JWT access tokens,
rotating refresh tokens, signed consent requests and discovery metadata. Its MCP
and CIMD plugins use the maintained DNS-pinned, private-address-blocking metadata
fetcher. DCR is explicitly supported for compatible clients, with a registration
rate limit. Resource/client admin endpoints are denied; only authorization-code
and refresh grants are enabled. JWT browser-session minting is disabled.

The MCP route verifies signature, issuer, audience, expiry and `portfolio:read`,
then checks the exact still-existing user/client consent on
every request. JWTs contain their consent ID, so reconnecting does not reactivate
an older revoked grant. All tools run in the verified user's scope; they accept no
user-ID input. Financial mutation tools require an additional write scope. The route rejects untrusted
origins/hosts, bounds streamed request bodies, rate-limits reads and returns private
no-store responses. Modern stateless MCP and stateless 2025 compatibility use the
official SDK; no persistent transport/session service or polling worker is added.
Last-use writes are throttled to five minutes and affect authorization metadata
only. Financial backups intentionally exclude sessions, signing keys and OAuth
credentials/consents. Auth tables are additive and production migration/release
still requires explicit approval.

The verified stable production connector URL is
`https://my-portifolio-eight-ruddy.vercel.app/api/mcp`. Local Settings displays
this public link for later cloud-client setup; local OAuth and grants
remain scoped to the local resource. The production endpoint becomes usable only
after the reviewed release (including its production migrations) and resumption
of the Vercel project. Merely resuming the older deployment does not install MCP.

## Optional trade authorization

New clients may request `portfolio:read portfolio:write offline_access`. The
consent screen explicitly displays Read & Trade access. Existing read-only
connections do not gain that scope automatically; reconnect and authorize the
additional scope to use `portfolio_record_trade`. Settings shows each connection's
permission and permits revocation of either kind. Read-only clients additionally
have `portfolio_trade_requirements`, which lists exact required execution inputs
and owned asset IDs without recording anything.

The mutation tool records buys/sells of owned or newly verified quoted securities
and cryptocurrency. It does not execute broker orders. Bonds, CDBs and savings
continue to require their contract-specific app forms. The chatbot must ask for
missing or unclear screenshot values, not substitute a current quote for the
execution price. Native currency, exact quantity/price/commission and actual date
use the same purchase engine as the site. Insufficient cash returns a structured
shortfall with no trade/deposit committed. A user-approved retry can include the
explicit funding date, currency and amount. Disabled currencies require Settings;
the tool does not silently enable currencies or perform a currency exchange.

Each logical trade has a new UUID; retries of that exact trade reuse it. Concurrent
retries are serialized and deduplicated. An ID already used for a changed/edited
trade is rejected. After deleting a trade deliberately, never resend its old
request; read the current history and use a new ID only for a new instruction.

The retired `users.mcp_enabled` field remains stored for schema compatibility but
is not consulted or changed. Removing the global switch requires no migration,
financial write or automatic upgrade of existing read-only grants.

## Multiple portfolios and existing authorizations

New clients can request `portfolio:all` alongside read and optional trade scopes.
The consent page explicitly names all current and future owned portfolios. Its
reference is the user ID, but global access requires the new scope in **both**
the signed token and the current consent. Old grants remain bound to their
original portfolio, including migrated portfolios whose ID equals their user ID.
Reconnecting with explicit account-wide consent is required to broaden access.

`portfolio_list` returns only authorized portfolio IDs and names. Financial tools
accept `portfolioId`; it is mandatory when multiple portfolios are authorized.
The route verifies the target before entering its user/portfolio context. Foreign
IDs, a legacy grant targeting another portfolio and batch calls are rejected.
Every read result includes the selected portfolio ID. Purchases and sales reuse
the existing atomic, idempotent trade flow and cannot target another portfolio’s
asset. Account-wide access does not introduce broker execution or new pension
mutation tools. Revoke works from either portfolio and revokes tokens only for
the selected grant’s user, client, resource and reference.

`DOTENV_CONFIG_PATH=.env.docker node --import tsx scripts/test-mcp-isolated.ts`
uses only disposable schemas on loopback Docker PostgreSQL, never Neon. It checks
PKCE, legacy scope isolation, account-wide consent, explicit selection, foreign
ownership, read/write distinction, atomic funding, retries and revocation.


### Discovery correction — 2 January 2027

Both protected-resource metadata URLs advertise read, write and account-wide
portfolio scopes, matching the authorization server and existing tool support.
Previously only read was advertised here, so discovery-based clients could request
only read access despite the implemented trade tool. Existing read-only consents
and tokens remain read-only. Reconnect the client after release and approve the
Read & Trade consent to enable recording purchases and sales. If a client still
requests only read, configure its requested scopes to include portfolio:write;
the server never silently adds permission to a signed authorization request.
