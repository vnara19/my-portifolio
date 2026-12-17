import { test } from "node:test";
import assert from "node:assert/strict";
import { registrationPreferences } from "@/modules/auth/registration-preferences";
import { mcpResource } from "@/modules/mcp/config";
test("registration requires a main currency, enabled set and valid annual risk-free rate",()=>{
 const valid={reportingCurrency:"EUR",enabledCurrencies:["EUR","USD"],riskFreeRate:3.25};
 assert.ok(registrationPreferences.safeParse(valid).success);
 for(const invalid of [{},{...valid,enabledCurrencies:["USD"]},{...valid,riskFreeRate:-1},{...valid,riskFreeRate:101},{...valid,riskFreeRate:3.251},{...valid,riskFreeRate:NaN},{...valid,reportingCurrency:"CHF"}])assert.equal(registrationPreferences.safeParse(invalid).success,false);
});
test("MCP resource forbids remote HTTP, credentials and query-string secrets",()=>{
 const previous=process.env.MCP_SERVER_URL;
 try {
  for(const url of ["http://remote.example/mcp","https://user:secret@example.com/mcp","https://example.com/mcp?token=secret","https://example.com/mcp#fragment"]){process.env.MCP_SERVER_URL=url;assert.throws(mcpResource);}
  process.env.MCP_SERVER_URL="http://localhost:3000/api/mcp";assert.equal(mcpResource(),process.env.MCP_SERVER_URL);
  process.env.MCP_SERVER_URL="https://portfolio.example/api/mcp";assert.equal(mcpResource(),process.env.MCP_SERVER_URL);
 } finally {if(previous===undefined)delete process.env.MCP_SERVER_URL;else process.env.MCP_SERVER_URL=previous;}
});
