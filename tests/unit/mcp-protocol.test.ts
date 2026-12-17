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
  assert.equal(payload.result.tools.length,4);assert.ok(payload.result.tools.every((tool:{annotations:{readOnlyHint:boolean;destructiveHint:boolean}})=>tool.annotations.readOnlyHint && !tool.annotations.destructiveHint));
  await handler.close();
 }
});
