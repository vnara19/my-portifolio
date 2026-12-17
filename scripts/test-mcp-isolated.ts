/** Authentication and MCP writes use disposable records in an isolated schema. */
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";
import { getPrismaClient } from "../src/lib/prisma";
import { getAuth } from "../src/modules/auth/auth";
import { runAsUser } from "../src/lib/user-db";
import { readMcpAccount, revokeMcpConnection, setMcpEnabled } from "../src/modules/mcp/account";
import { PROTOCOL_VERSION_META_KEY, CLIENT_INFO_META_KEY, CLIENT_CAPABILITIES_META_KEY } from "@modelcontextprotocol/server";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { POST as mcpPost } from "../src/app/api/mcp/route";
import { mcpResource } from "../src/modules/mcp/config";
async function main() {
  const original=process.env.DATABASE_URL!; assert.ok(original);
  const direct=new URL(original);direct.hostname=direct.hostname.replace('-pooler.','.');
  const schema=`mcp_test_${Date.now()}`;assert.match(schema,/^mcp_test_\d+$/);
  const control=new Client({connectionString:direct.toString(),connectionTimeoutMillis:15000}); await control.connect();
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    const setup=new Client({connectionString:direct.toString(),options:`-c search_path="${schema}"`,connectionTimeoutMillis:15000});await setup.connect();
    try { const batches=[]; for(const folder of (await readdir('prisma/migrations')).filter(name=>/^\d/.test(name)).sort()) {const sql=await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8');assert.ok(!/public\.|"public"|DROP SCHEMA|^BEGIN;|^COMMIT;|CONCURRENTLY/im.test(sql));batches.push(`BEGIN;\n${sql}\nCOMMIT;`);} await setup.query(batches.join('\n')); } finally {await setup.end();}
    const isolated=new URL(direct);isolated.searchParams.set('schema',schema);process.env.DATABASE_URL=isolated.toString();process.env.BETTER_AUTH_URL='http://localhost:3000';process.env.AUTH_ALLOWED_HOSTS='localhost:3000';process.env.MCP_SERVER_URL='http://localhost:3000/api/mcp';
    const db=getPrismaClient()!,auth=getAuth(),origin='http://localhost:3000';
    const call=async(path:string,body?:unknown,cookie?:string,form=false)=>{const response=await auth.handler(new Request(`${origin}/api/auth${path}`,{method:body?'POST':'GET',headers:{origin,'x-forwarded-for':'127.0.0.1','content-type':form?'application/x-www-form-urlencoded':'application/json',...(cookie?{cookie}:{})},...(body?{body:form?new URLSearchParams(body as Record<string,string>):JSON.stringify(body)}:{})}));if(!response.ok){const diagnostic=await response.clone().json().catch(()=>({}));console.log(JSON.stringify({path:path.split('?')[0],status:response.status,code:diagnostic.code,error:diagnostic.error,message:diagnostic.message,description:diagnostic.error_description}));}return response;};
    const password=`Mcp!9${randomBytes(18).toString('hex')}`,email=`mcp-${randomUUID()}@example.invalid`;
    const invalid=await call('/sign-up/email',{name:'Missing preferences',email,password});assert.notEqual(invalid.status,200);
    const signup=await call('/sign-up/email',{name:'MCP isolated',email,password,reportingCurrency:'EUR',enabledCurrencies:['USD','EUR','BRL'],riskFreeRate:3.25});const signupResult=await signup.json();assert.equal(signup.status,200,`Registration failed: ${String(signupResult.code ?? '')} ${String(signupResult.message ?? '')}`);const userId=signupResult.user.id;
    const user=await db.user.findUniqueOrThrow({where:{id:userId}});assert.equal(user.reportingCurrency,'EUR');assert.equal(user.riskFreeRate.toFixed(),'3.25');assert.deepEqual(user.enabledCurrencies,['USD','EUR','BRL']);assert.equal(user.mcpEnabled,false);
    const login=await call('/sign-in/email',{email,password});assert.equal(login.status,200);
    const cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
    const session=await call('/get-session',undefined,cookie);assert.equal(session.status,200);const sessionBody=await session.json();assert.equal(sessionBody.user.riskFreeRate,3.25,'Prisma decimals are serialized before authentication clones the user.');
    assert.notEqual((await call('/update-user',{enabledCurrencies:['USD']},cookie)).status,200,'Auth profile updates cannot bypass portfolio validation.');
    const other=await db.user.create({data:{name:'Other MCP user',email:`mcp-other-${randomUUID()}@example.invalid`}});
    await runAsUser(userId,()=>setMcpEnabled(true));
    const resource=mcpResource(),redirect='http://127.0.0.1:45678/callback';
    const registration=await call('/oauth2/register',{client_name:'Isolated MCP client',redirect_uris:[redirect],token_endpoint_auth_method:'none',application_type:'native',grant_types:['authorization_code','refresh_token'],response_types:['code'],scope:'portfolio:read offline_access'});assert.equal(registration.status,201);
    const client=await registration.json();
    const authorize=async()=>{
      const verifier=randomBytes(32).toString('base64url'),state=randomUUID();
      const query=new URLSearchParams({response_type:'code',client_id:client.client_id,redirect_uri:redirect,scope:'portfolio:read offline_access',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',resource});
      const response=await call(`/oauth2/authorize?${query}`,undefined,cookie);assert.equal(response.status,302);
      const location=new URL(response.headers.get('location')!,origin);assert.equal(location.pathname,'/mcp/authorize');
      const signed=location.search.slice(1);assert.equal(await verifyOAuthQueryParams(signed,process.env.BETTER_AUTH_SECRET!),true);
      const accepted=await call('/oauth2/consent',{accept:true,oauth_query:signed},cookie);assert.equal(accepted.status,200);
      const payload=await accepted.json(),callback=new URL(payload.url);assert.equal(callback.searchParams.get('state'),state);
      const exchanged=await call('/oauth2/token',{grant_type:'authorization_code',client_id:client.client_id,redirect_uri:redirect,code:callback.searchParams.get('code')!,code_verifier:verifier,resource},undefined,true);assert.equal(exchanged.status,200);
      const tokens=await exchanged.json();assert.ok(tokens.access_token);assert.ok(tokens.refresh_token);return tokens;
    };
    const tokens=await authorize();
    const institution=await db.institution.create({data:{userId,name:'Portfolio',normalizedName:'portfolio'}}),account=await db.account.create({data:{userId,name:'Main',institutionId:institution.id}});
    const date=new Date().toISOString().slice(0,10),monthDate=new Date(`${date.slice(0,7)}-01`);
    const month=await db.portfolioMonth.create({data:{userId,referenceDate:monthDate}}),asset=await db.asset.create({data:{userId,name:'Own isolated holding',normalizedKey:'mcp-own',assetType:'br-stock',baseCurrency:'BRL'}});
    const held=await db.position.create({data:{userId,accountId:account.id,assetId:asset.id,portfolioMonthId:month.id,quantity:3,totalBrl:300}});
    await db.positionTransaction.create({data:{userId,positionId:held.id,kind:'CONTRIBUTION',occurredOn:new Date(date),quantity:3,amountBrl:300,unitPriceBrl:100,note:'Purchase: 3 × BRL 100; commission BRL 0; FX 1 BRL/BRL.'}});
    await db.cashBook.create({data:{userId}});await db.cashMovement.create({data:{userId,kind:'DEPOSIT',occurredOn:new Date(date),currency:'BRL',amount:300,fxBrl:1,usdRateBrl:5,eurRateBrl:6}});
    await db.asset.create({data:{userId:other.id,name:'Other user private holding',normalizedKey:'mcp-other',assetType:'us-stock',baseCurrency:'USD'}});
    for(const symbol of ['USD','EUR']) {
      await db.dailyQuote.create({data:{symbol,instrumentType:'FIAT',baseCurrency:symbol,quoteDate:new Date(date),valueBrl:symbol==='USD'?5:6,provider:'isolated-test',fetchedAt:new Date()}});
      await db.marketQuote.create({data:{referenceDate:monthDate,symbol,instrumentType:'FIAT',baseCurrency:symbol,quoteDate:new Date(date),valueBrl:symbol==='USD'?5:6}});
    }
    const request=(method:string,params:unknown={},token?:string,originHeader?:string)=>mcpPost(new Request(resource,{method:'POST',headers:{host:'localhost:3000','content-type':'application/json',accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28','MCP-Method':method,...(method==='tools/call'?{'Mcp-Name':String((params as {name:string}).name)}:{}),...(token?{authorization:`Bearer ${token}`} : {}),...(originHeader?{origin:originHeader}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{...(params as object),_meta:{[PROTOCOL_VERSION_META_KEY]:'2026-07-28',[CLIENT_INFO_META_KEY]:{name:'isolated-test',version:'1'},[CLIENT_CAPABILITIES_META_KEY]:{}}}})}));
    const anonymous=await request('tools/list');assert.equal(anonymous.status,401);assert.ok(anonymous.headers.get('www-authenticate')?.includes('resource_metadata'));
    assert.equal((await request('tools/list',{},tokens.access_token,'https://untrusted.invalid')).status,403);
    const initialize=await request('server/discover',{},tokens.access_token);assert.equal(initialize.status,200,await initialize.clone().text());
    const decode=async(response:Response)=>{const text=await response.text();if(response.headers.get('content-type')?.includes('application/json'))return JSON.parse(text);return JSON.parse(text.split('\n').find(line=>line.startsWith('data: '))!.slice(6));};
    const tools=await decode(await request('tools/list',{},tokens.access_token));assert.equal(tools.result.tools.length,4);assert.ok(tools.result.tools.every((tool:{annotations:{readOnlyHint:boolean}})=>tool.annotations.readOnlyHint));
    const positionResponse=await request('tools/call',{name:'portfolio_positions',arguments:{}},tokens.access_token);assert.equal(positionResponse.status,200,await positionResponse.clone().text());const positions=await decode(positionResponse);assert.ok(positions.result && !positions.result.isError,JSON.stringify(positions.error ?? {}));const data=JSON.parse(positions.result.content[0].text);assert.equal(data.reportingCurrency,'EUR');assert.equal(data.positions.length,1);assert.equal(data.positions[0].name,'Own isolated holding');assert.equal(data.positions[0].reportingValue,50);assert.ok(!JSON.stringify(data).includes('Other user private holding'));
    assert.equal(await db.positionTransaction.count({where:{userId}}),1);assert.equal(await db.cashMovement.count({where:{userId}}),1);
    const before=await runAsUser(userId,()=>readMcpAccount());assert.equal(before.connections.length,1);assert.ok(before.connections[0].lastUsedAt);
    await assert.rejects(()=>runAsUser(other.id,()=>revokeMcpConnection(before.connections[0].id)));
    await runAsUser(userId,()=>revokeMcpConnection(before.connections[0].id));assert.equal((await request('tools/list',{},tokens.access_token)).status,403);
    const newer=await authorize();assert.equal((await request('tools/list',{},tokens.access_token)).status,403,'Re-authorizing does not reactivate an older consent JWT.');assert.equal((await request('tools/list',{},newer.access_token)).status,200);
    await runAsUser(userId,()=>setMcpEnabled(false));assert.equal((await request('tools/list',{},newer.access_token)).status,403);
    const refresh=await call('/oauth2/token',{grant_type:'refresh_token',client_id:client.client_id,refresh_token:newer.refresh_token,resource},undefined,true);assert.notEqual(refresh.status,200);
    assert.equal(await db.positionTransaction.count({where:{userId}}),1);assert.equal(await db.cashMovement.count({where:{userId}}),1);
    const secondLogin=await call('/sign-in/email',{email,password});const secondCookie=secondLogin.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
    const newPassword=`Next!9${randomBytes(18).toString('hex')}`;assert.equal((await call('/change-password',{currentPassword:password,newPassword,revokeOtherSessions:true},cookie)).status,200);
    assert.equal(await (await call('/get-session',undefined,secondCookie)).json(),null,'Password changes still revoke other browser sessions.');
    assert.equal((await call('/sign-in/email',{email,password:newPassword})).status,200);
    console.log('PASS: signup preferences, decimal session serialization, OAuth PKCE, signed consent, scoped read-only MCP, user isolation, origin rejection, no financial writes, per-client revocation, old-token rejection and disable/refresh revocation.');
  } finally {await getPrismaClient()?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();process.env.DATABASE_URL=original;}
}
main().catch(error=>{console.error(error instanceof Error?(error.stack ?? error.message).split('\n').slice(0,5).join('\n').replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'):'Isolated MCP verification failed.');process.exitCode=1;});
