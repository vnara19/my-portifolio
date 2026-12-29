export const ALL_PORTFOLIOS_SCOPE = "portfolio:all";
export const PORTFOLIO_WRITE_SCOPE = "portfolio:write";
export const PORTFOLIO_READ_SCOPE = "portfolio:read";
export function mcpResource() {
  const base = process.env.MCP_SERVER_URL ?? `${process.env.BETTER_AUTH_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")}/api/mcp`;
  const url = new URL(base);
  if (url.username || url.password || url.search || url.hash || !(url.protocol === "https:" || url.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(url.hostname))) throw new Error("Configure a canonical HTTPS MCP URL, or loopback HTTP for local testing.");
  return url.toString().replace(/\/$/, "");
}

/** Verified stable production alias; local OAuth keeps its own resource identity. */
export const MCP_PRODUCTION_ENDPOINT = "https://my-portifolio-eight-ruddy.vercel.app/api/mcp";

export function hasMcpWriteAccess(tokenScope: string | undefined, grantScopes: string[]) {
  return grantScopes.includes(PORTFOLIO_WRITE_SCOPE) && (tokenScope ?? "").split(" ").includes(PORTFOLIO_WRITE_SCOPE);
}
