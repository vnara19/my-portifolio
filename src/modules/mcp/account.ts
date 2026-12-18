import { getUserDb, currentUserId } from "@/lib/user-db";
import { mcpResource, PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE, MCP_PRODUCTION_ENDPOINT } from "./config";
export type McpAccount = { enabled: boolean; endpoint: string; productionEndpoint: string; connections: { id: string; name: string; clientId: string; canWrite: boolean; authorizedAt: string; lastUsedAt: string | null }[] };
export async function readMcpAccount(): Promise<McpAccount> {
  const db = (await getUserDb())!, userId = await currentUserId();
  const [user, grants] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { mcpEnabled: true } }),
    db.oauthConsent.findMany({ where: { userId, scopes: { has: PORTFOLIO_READ_SCOPE }, resources: { has: mcpResource() } }, include: { clientRelation: { select: { name: true, clientId: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  return { enabled: user.mcpEnabled, endpoint: mcpResource(), productionEndpoint: MCP_PRODUCTION_ENDPOINT, connections: grants.map(grant => ({ id: grant.id, name: grant.clientRelation.name || "MCP client", clientId: grant.clientId, canWrite: grant.scopes.includes(PORTFOLIO_WRITE_SCOPE), authorizedAt: grant.createdAt.toISOString(), lastUsedAt: grant.lastUsedAt?.toISOString() ?? null })) };
}
export async function setMcpEnabled(enabled: boolean) {
  const db = (await getUserDb())!, userId = await currentUserId();
  await db.$transaction(async tx => {
    await tx.user.update({ where: { id: userId }, data: { mcpEnabled: enabled } });
    if (!enabled) {
      await tx.oauthAccessToken.updateMany({ where: { userId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
      await tx.oauthRefreshToken.updateMany({ where: { userId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
      await tx.oauthConsent.deleteMany({ where: { userId, resources: { has: mcpResource() } } });
    }
  });
}
export async function revokeMcpConnection(id: string) {
  const db = (await getUserDb())!, userId = await currentUserId();
  await db.$transaction(async tx => {
    const grant = await tx.oauthConsent.findFirst({ where: { id, userId, resources: { has: mcpResource() } } });
    if (!grant) throw new Error("This connection is no longer available.");
    await tx.oauthAccessToken.updateMany({ where: { userId, clientId: grant.clientId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
    await tx.oauthRefreshToken.updateMany({ where: { userId, clientId: grant.clientId, resources: { has: mcpResource() } }, data: { revoked: new Date() } });
    await tx.oauthConsent.delete({ where: { id: grant.id } });
  });
}
