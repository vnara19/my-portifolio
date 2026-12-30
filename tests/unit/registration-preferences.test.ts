import {tokenUserProfile} from '@/modules/auth/token-user-profile';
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

test('optional annual profile accepts only a complete profile in an enabled currency',()=>{
 const base={reportingCurrency:'USD',enabledCurrencies:['USD','EUR'],riskFreeRate:2};
 assert.ok(registrationPreferences.safeParse(base).success);
 const financial={...base,financialAge:35,financialEarnings:'60000',financialCurrency:'EUR'};
 assert.ok(registrationPreferences.safeParse(financial).success);
 for(const patch of [{financialAge:15},{financialAge:101},{financialCurrency:'BRL'},{financialEarnings:'-1'},{financialEarnings:'12.345'},{financialCurrency:undefined}])assert.equal(registrationPreferences.safeParse({...financial,...patch}).success,false);
});

test('account income fields are excluded from authentication claims',()=>{assert.deepEqual(tokenUserProfile({id:'owner',name:'Name',email:'owner@example.invalid',financialAge:35,financialEarnings:'60000',financialCurrency:'EUR',financialYear:2026,financialRevision:'revision'}),{id:'owner',name:'Name',email:'owner@example.invalid'});});


test('registration validates benchmark selection against enabled currencies',()=>{
 const base={reportingCurrency:'EUR',enabledCurrencies:['EUR','USD'],riskFreeRate:2};
 assert.equal(registrationPreferences.parse(base).benchmark,'SP500');
 assert.equal(registrationPreferences.parse({...base,benchmark:'USD'}).benchmark,'USD');
 assert.equal(registrationPreferences.safeParse({...base,benchmark:'CDI'}).success,false);
 assert.equal(registrationPreferences.safeParse({...base,benchmark:'unknown'}).success,false);
 assert.equal(registrationPreferences.parse({...base,enabledCurrencies:['EUR','USD','BRL'],benchmark:'CDI'}).benchmark,'CDI');
});
