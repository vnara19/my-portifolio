import { hasMcpWriteAccess } from "@/modules/mcp/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMcpHandler, PROTOCOL_VERSION_META_KEY, CLIENT_CAPABILITIES_META_KEY } from "@modelcontextprotocol/server";
import { portfolioMcpServer } from "@/modules/mcp/portfolio-tools";
async function decode(response:Response){const text=await response.text();return JSON.parse(response.headers.get('content-type')?.includes('application/json')?text:text.split('\n').find(line=>line.startsWith('data: '))!.slice(6));}
test("read-only MCP tools support modern and stateless legacy clients without a database read",async()=>{
 for(const version of ['2026-07-28','2025-11-25']){
  const handler=createMcpHandler(()=>portfolioMcpServer('no-auth-context'),{legacy:'stateless'});
  const response=await handler.fetch(new Request('http://localhost:3000/api/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream','MCP-Protocol-Version':version,'MCP-Method':'tools/list'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:version==='2026-07-28'?{_meta:{[PROTOCOL_VERSION_META_KEY]:version,[CLIENT_CAPABILITIES_META_KEY]:{}}}:{}})}));
  assert.equal(response.status,200,await response.clone().text());const payload=await decode(response);
  assert.equal(payload.result.tools.length,6);assert.ok(payload.result.tools.every((tool:{annotations:{readOnlyHint:boolean;destructiveHint:boolean}})=>tool.annotations.readOnlyHint && !tool.annotations.destructiveHint));
  await handler.close();
 }
});

test("trade tools require an explicitly writable MCP server",async()=>{
 const handler=createMcpHandler(()=>portfolioMcpServer('no-auth-context',true),{legacy:'stateless'});
 const response=await handler.fetch(new Request('http://localhost:3000/api/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-11-25','MCP-Method':'tools/list'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}));
 const payload=await decode(response);
 const writes=payload.result.tools.filter((tool:{annotations:{readOnlyHint:boolean}})=>!tool.annotations.readOnlyHint);
 assert.equal(writes.length,1);assert.equal(writes[0].name,'portfolio_record_trade');assert.equal(writes[0].annotations.idempotentHint,true);
 await handler.close();
});

test("write authorization requires both signed token scope and current consent",()=>{
 assert.equal(hasMcpWriteAccess('portfolio:read portfolio:write',['portfolio:read','portfolio:write']),true);
 assert.equal(hasMcpWriteAccess('portfolio:read',['portfolio:read','portfolio:write']),false);
 assert.equal(hasMcpWriteAccess('portfolio:read portfolio:write',['portfolio:read']),false);
 assert.equal(hasMcpWriteAccess(undefined,['portfolio:read','portfolio:write']),false);
});

import {chooseMcpPortfolio} from '@/modules/mcp/portfolio-target';
test('financial MCP calls require a chosen authorized portfolio and reject foreign or malformed targets',()=>{
 const a={id:'10000000-0000-4000-8000-000000000001'},b={id:'10000000-0000-4000-8000-000000000002'};
 assert.deepEqual(chooseMcpPortfolio([a],undefined),{ok:true,portfolioId:a.id});
 assert.equal(chooseMcpPortfolio([a,b],undefined).ok,false);
 assert.deepEqual(chooseMcpPortfolio([a,b],b.id),{ok:true,portfolioId:b.id});
 for(const value of [b.id,'invalid',null,{},''])assert.equal(chooseMcpPortfolio([a],value).ok,false);
});


import { GET as resourceMetadata } from '@/app/.well-known/oauth-protected-resource/route';
import { GET as pathResourceMetadata } from '@/app/.well-known/oauth-protected-resource/api/mcp/route';
import { ALL_PORTFOLIOS_SCOPE, mcpResource, PORTFOLIO_READ_SCOPE, PORTFOLIO_WRITE_SCOPE } from '@/modules/mcp/config';
test('both MCP discovery URLs advertise supported write access without granting it',async()=>{
 for(const get of [resourceMetadata,pathResourceMetadata]){
  const response=get(),metadata=await response.json();
  assert.equal(metadata.resource,mcpResource());
  assert.deepEqual(metadata.scopes_supported,[PORTFOLIO_READ_SCOPE,PORTFOLIO_WRITE_SCOPE,ALL_PORTFOLIOS_SCOPE]);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(metadata.bearer_methods_supported,['header']);
 }
 assert.equal(hasMcpWriteAccess(PORTFOLIO_READ_SCOPE,[PORTFOLIO_READ_SCOPE]),false);
});
