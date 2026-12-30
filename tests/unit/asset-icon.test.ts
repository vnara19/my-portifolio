import {test} from "node:test";
import assert from "node:assert/strict";
import {assetIcon} from "../../src/modules/portfolio/domain/asset-icon";
import {existsSync} from "node:fs";

test("current holdings and treasury resolve to local issuer icons",()=>{
 for(const symbol of ["UETW","CSH2","EGLN","PPFD","XDWT","BTCUSD"]){const source=assetIcon(symbol);assert.ok(source?.startsWith("/asset-icons/"));assert.ok(existsSync(`public${source}`));}
 assert.ok(existsSync(`public${assetIcon("Tesouro Selic","","treasury")}`));
});
test("unknown or ambiguous instruments never receive a guessed US issuer",()=>{
 assert.equal(assetIcon("ABC","Unknown","eu-market"),null);
 assert.equal(assetIcon("<script>","Unknown","us-stock"),null);
 assert.equal(assetIcon("AAPL","Apple","us-stock"),"https://images.financialmodelingprep.com/symbol/AAPL.png");
 assert.equal(assetIcon("PETR4","Petrobras","br-stock","PETR4.SA"),"https://icons.brapi.dev/icons/PETR4.svg");
 assert.equal(assetIcon("ABC","Unknown","eu-market","https://attacker.invalid"),null);
 assert.equal(assetIcon("NEW","UBS World Fund","eu-market"),"/asset-icons/ubs.svg");
});

test("Brazilian listed companies, ETFs and FIIs share the B3 logo source",()=>{
 for(const ticker of ['PETR4','BOVA11','HGLG11','VALE3','ITUB4','BBAS3']){
  for(const suffix of ['', '.SA', '.SAO'])assert.equal(assetIcon(ticker+suffix,'','br-market'),`https://icons.brapi.dev/icons/${ticker}.svg`);
 }
 assert.equal(assetIcon('PETR4','','eu-market'),null);
 assert.equal(assetIcon('https://bad.invalid','','br-stock'),null);
});
