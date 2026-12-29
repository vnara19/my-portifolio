import { z } from "zod";
import { getPrismaClient } from "@/lib/prisma";
import { ALL_PORTFOLIOS_SCOPE, mcpResource, PORTFOLIO_READ_SCOPE, hasMcpWriteAccess } from "./config";
const claimsSchema = z.object({ sub: z.string().uuid(), azp: z.string().min(1), portfolio_grant: z.string().uuid(), scope: z.string().optional() });
/** Signature validation happens first. Consent is checked on every request so
 * revocation is immediate, including for previously issued JWT access tokens. */
export async function authorizeMcpClaims(input: unknown) {
  const parsed = claimsSchema.safeParse(input); if (!parsed.success) return null;
  const db = getPrismaClient(); if (!db) return null;
  const { sub, azp, portfolio_grant } = parsed.data;
  const grant = await db.oauthConsent.findFirst({ where: { id: portfolio_grant, userId: sub, clientId: azp, scopes: { has: PORTFOLIO_READ_SCOPE }, resources: { has: mcpResource() }, clientRelation: { OR: [{ disabled: false }, { disabled: null }] } }, select: { id: true, scopes: true,referenceId:true } });
  if (!grant || !grant.referenceId) return null;
  // Legacy portfolio grants never become account-wide just because IDs happen to match.
  const allPortfolios=grant.referenceId===sub&&grant.scopes.includes(ALL_PORTFOLIOS_SCOPE)&&(parsed.data.scope??'').split(' ').includes(ALL_PORTFOLIOS_SCOPE);
  const portfolios=await db.portfolio.findMany({where:{userId:sub,...(allPortfolios?{}:{id:grant.referenceId})},select:{id:true,name:true},orderBy:{createdAt:'asc'}});
  if(!portfolios.length)return null;
  return { userId:sub,portfolioId:portfolios[0].id,portfolios,allPortfolios,clientId:azp,grantId:grant.id,canWrite:hasMcpWriteAccess(parsed.data.scope,grant.scopes) };
}
