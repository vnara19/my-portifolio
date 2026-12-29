import {getCurrentPortfolio} from "@/lib/user-db";
import { getServerT } from "@/lib/i18n/server";
import { redirect } from "next/navigation";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { getSessionUser } from "@/modules/auth/session";
import { getPrismaClient } from "@/lib/prisma";
import { McpConsentForm } from "@/modules/mcp/consent-form";
import { ALL_PORTFOLIOS_SCOPE, mcpResource, PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE } from "@/modules/mcp/config";
export const dynamic = "force-dynamic";
export default async function McpAuthorizePage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
 const tr = await getServerT();

  const params = new URLSearchParams(Object.entries(await searchParams).flatMap(([key,value])=>typeof value==="string"?[[key,value]]:Array.isArray(value)?value.map(item=>[key,item]):[]));
  const signed = params.toString();
  if (!await verifyOAuthQueryParams(signed,process.env.BETTER_AUTH_SECRET!)) return <main className="grid min-h-dvh place-items-center p-6"><p className="text-sm text-destructive">{tr("This connection request expired or is invalid. Start again from your MCP client.")}</p></main>;
  const user = await getSessionUser();
  if (!user) redirect(`/entrar?para=${encodeURIComponent(`/mcp/authorize?${signed}`)}`);
  const clientId=params.get("client_id"),target=params.get("redirect_uri"),resources=params.getAll("resource"),scope=(params.get("scope")??"").split(" ");
  const db=getPrismaClient()!;
  const client=await db.oauthClient.findUnique({where:{clientId:clientId??""},select:{name:true,disabled:true,redirectUris:true}});
  if (!client || client.disabled || !target || resources.length !== 1 || !resources.includes(mcpResource()) || !scope.includes(PORTFOLIO_READ_SCOPE) || scope.some(value=>value && ![PORTFOLIO_READ_SCOPE,PORTFOLIO_WRITE_SCOPE,ALL_PORTFOLIOS_SCOPE,"offline_access"].includes(value))) return <main className="grid min-h-dvh place-items-center p-6"><p className="text-sm text-destructive">{tr("This client or permission request is not supported.")}</p></main>;
  const url=new URL(target),destination=url.host||target;
  return <main className="app-canvas grid min-h-dvh place-items-center px-5 py-10"><McpConsentForm allPortfolios={scope.includes(ALL_PORTFOLIOS_SCOPE)} portfolioName={scope.includes(ALL_PORTFOLIOS_SCOPE)?tr("All Your Portfolios"):(await getCurrentPortfolio()).name} clientName={client.name||"MCP client"} clientId={clientId!} destination={destination} canWrite={scope.includes(PORTFOLIO_WRITE_SCOPE)}/></main>;
}
