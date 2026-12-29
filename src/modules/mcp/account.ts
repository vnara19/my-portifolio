import { getUserDb, currentUserId,currentPortfolioId } from "@/lib/user-db";
import { mcpResource, PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE, MCP_PRODUCTION_ENDPOINT } from "./config";
export type McpAccount = { endpoint: string; productionEndpoint: string; connections: { id: string; name: string; clientId: string; canWrite: boolean; authorizedAt: string; lastUsedAt: string | null }[] };
export async function readMcpAccount(): Promise<McpAccount> {
  const db = (await getUserDb())!, userId = await currentUserId();
  const grants = await db.oauthConsent.findMany({ where: { userId,referenceId:await currentPortfolioId(), scopes: { has: PORTFOLIO_READ_SCOPE }, resources: { has: mcpResource() } }, include: { clientRelation: { select: { name: true, clientId: true } } }, orderBy: { createdAt: "desc" } });
  return { endpoint: mcpResource(), productionEndpoint: MCP_PRODUCTION_ENDPOINT, connections: grants.map(grant => ({ id: grant.id, name: grant.clientRelation.name || "MCP client", clientId: grant.clientId, canWrite: grant.scopes.includes(PORTFOLIO_WRITE_SCOPE), authorizedAt: grant.createdAt.toISOString(), lastUsedAt: grant.lastUsedAt?.toISOString() ?? null })) };
}
export async function revokeMcpConnection(id: string) {
  const db = (await getUserDb())!, userId = await currentUserId();
  await db.$transaction(async tx => {
    const grant = await tx.oauthConsent.findFirst({ where: { id, userId,referenceId:await currentPortfolioId(), resources: { has: mcpResource() } } });
    if (!grant) throw new Error("This connection is no longer available.");
    await tx.oauthAccessToken.updateMany({ where: { userId,referenceId:await currentPortfolioId(), clientId: grant.clientId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
    await tx.oauthRefreshToken.updateMany({ where: { userId,referenceId:await currentPortfolioId(), clientId: grant.clientId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
    await tx.oauthConsent.delete({ where: { id: grant.id } });
  });
}
