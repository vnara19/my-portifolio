import { revalidatePath } from "next/cache";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { requireMcpAuth } from "@better-auth/mcp";
import { getAuth } from "@/modules/auth/auth";
import { getPrismaClient } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { BodyLimitError, limitedBytes } from "@/lib/request-body";
import { runAsUser } from "@/lib/user-db";
import { authorizeMcpClaims } from "@/modules/mcp/authorization";
import { mcpResource, PORTFOLIO_READ_SCOPE } from "@/modules/mcp/config";
import { chooseMcpPortfolio } from "@/modules/mcp/portfolio-target";
import { portfolioMcpServer } from "@/modules/mcp/portfolio-tools";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(request: Request) {
  const expected = new URL(mcpResource()), origin = request.headers.get("origin");
  const allowedOrigins = new Set([expected.origin, "https://chatgpt.com", "https://claude.ai"]);
  if (new URL(request.url).host !== expected.host || request.headers.get("host") && request.headers.get("host") !== expected.host || origin && !allowedOrigins.has(origin)) return Response.json({ error:"Origin or host not allowed." },{status:403});
  const handler = requireMcpAuth(getAuth(), async (req,claims) => {
    const identity = await authorizeMcpClaims(claims);
    if (!identity) return Response.json({ error:"Portfolio access has not been authorized or this connection was revoked." },{status:403});
    const limit = await consumeRateLimit(`${identity.userId}:${identity.clientId}`,"mcp-read",60);
    if (!limit.allowed) return Response.json({error:"Too many requests."},{status:429,headers:{"Retry-After":String(limit.retryAfter)}});
    try {
      const bytes = await limitedBytes(req.body,32768,req.headers.get("content-length"));
      let target=identity.portfolioId;
      try {
        const body=JSON.parse(new TextDecoder().decode(bytes));
        const methodHint=req.headers.get('mcp-method'),nameHint=req.headers.get('mcp-name');
        if(methodHint&&methodHint!==body?.method||nameHint&&nameHint!==body?.params?.name)return Response.json({jsonrpc:'2.0',id:body?.id??null,error:{code:-32600,message:'Protocol headers must match the request body.'}},{status:400});
        if(Array.isArray(body))return Response.json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Batch requests are not supported. Choose one portfolio per request.'}},{status:400});
        if(body?.method==='tools/call'&&body?.params?.name!=='portfolio_list'){
          const choice=chooseMcpPortfolio(identity.portfolios,body.params?.arguments?.portfolioId);
          if(!choice.ok)return Response.json({jsonrpc:'2.0',id:body.id??null,result:{isError:true,content:[{type:'text',text:choice.message}]}},{headers:{'Cache-Control':'private, no-store'}});
          target=choice.portfolioId;
        }
      } catch { /* Let the protocol handler report malformed JSON. */ }
      const headers = new Headers(req.headers); headers.delete("content-length");
      const cleanRequest = new Request(req.url,{method:"POST",headers,body:bytes.buffer as ArrayBuffer});
      const response = await runAsUser(identity.userId,()=>createMcpHandler(()=>portfolioMcpServer(identity.userId, identity.canWrite, () => { revalidatePath("/"); revalidatePath("/posicoes"); revalidatePath("/analysis"); revalidatePath("/posicoes/[accountId]/[assetId]", "page"); },identity.portfolios,target),{legacy:"stateless"}).fetch(cleanRequest),target);
      await getPrismaClient()!.oauthConsent.updateMany({where:{id:identity.grantId,userId:identity.userId,OR:[{lastUsedAt:null},{lastUsedAt:{lt:new Date(Date.now()-300000)}}]},data:{lastUsedAt:new Date()}});
      response.headers.set("Cache-Control","private, no-store"); return response;
    } catch (error) {
      if(error instanceof BodyLimitError)return Response.json({error:"Request is too large."},{status:413});
      console.error("MCP request failed",{name:error instanceof Error?error.name:"Unknown"});
      return Response.json({error:"Portfolio data is temporarily unavailable."},{status:503});
    }
  },{resource:mcpResource(),requiredScopes:[PORTFOLIO_READ_SCOPE]});
  return handler(request);
}
export function GET(){return new Response(null,{status:405,headers:{Allow:"POST"}});}
