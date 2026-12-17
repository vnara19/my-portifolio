# Read-only portfolio MCP

Settings → MCP Connections is a standalone card after Data Backup and before
Account Settings. It provides the endpoint, enable/disable control,
authorized clients and last use. Access starts disabled. Enabling MCP does not
share data by itself: each chatbot must complete OAuth sign-in and explicit consent.
Revoke removes that client's consent and revokes its refresh/access records;
Disable MCP revokes every connection for that account.

## Connect

1. Start the normal local application with `./scripts/start-local.sh`.
2. In Settings → MCP Connections, enable MCP and copy `http://localhost:3000/api/mcp`.
3. Add that URL to a local MCP client that supports HTTP OAuth, then sign in and
   approve read-only access. The app displays the client identifier and callback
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

The four read-only tools expose portfolio value/gains/native cash, current
positions, bounded transaction history, and actual income versus pending bond
receipts. They reuse the existing USD/EUR/BRL calculations and stored quotations;
MCP calls do not refresh market providers, roll over months or create trades,
dividends, deposits, conversions or confirmations. Missing financial data remains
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
then checks the account flag and the exact still-existing user/client consent on
every request. JWTs contain their consent ID, so reconnecting does not reactivate
an older revoked grant. All tools run in the verified user's scope; they accept no
user-ID input and expose no financial mutation tools. The route rejects untrusted
origins/hosts, bounds streamed request bodies, rate-limits reads and returns private
no-store responses. Modern stateless MCP and stateless 2025 compatibility use the
official SDK; no persistent transport/session service or polling worker is added.
Last-use writes are throttled to five minutes and affect authorization metadata
only. Financial backups intentionally exclude sessions, signing keys and OAuth
credentials/consents. Auth tables are additive and production migration/release
still requires explicit approval.

The verified stable production connector URL is
`https://my-portifolio-eight-ruddy.vercel.app/api/mcp`. Local Settings displays
this public link for later cloud-client setup; local OAuth, grants and enablement
remain scoped to the local resource. The production endpoint becomes usable only
after the reviewed release (including its production migrations) and resumption
of the Vercel project. Merely resuming the older deployment does not install MCP.
