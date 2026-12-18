import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dividendCoverageApplies} from '@/modules/portfolio/domain/dividend-eligibility';
import {mcpTradeInput} from '@/modules/mcp/trade-tools';
test('coverage excludes reviewed accumulating shares and metals, retaining distributing or unknown stocks/funds',()=>{
 for(const quoteSymbol of ['UETW.DE','XDWT.DE','CSH2.PA','EGLN.L','PPFD.SG']) assert.equal(dividendCoverageApplies({name:'Fund',quoteSymbol}),false);
 assert.equal(dividendCoverageApplies({name:'Example UCITS ETF Acc',quoteSymbol:'TEST.DE'}),false);
 for(const quoteSymbol of ['AAPL','VWRL.AS','HGLG11.SA',null]) assert.equal(dividendCoverageApplies({name:'Example',quoteSymbol}),true);
});
test('MCP rejects missing execution data, invalid dates and negative quantities before reading the portfolio',()=>{
 const trade={requestId:'00000000-0000-4000-8000-000000000001',assetId:'00000000-0000-4000-8000-000000000002',side:'BUY',date:'2026-12-17',currency:'USD',quantity:'1',price:'100',commission:'0'};
 assert.equal(mcpTradeInput.safeParse(trade).success,true);
 for(const patch of [{date:'2026-02-30'},{quantity:'-1'},{commission:undefined},{market:'crypto',ticker:'BTC'},{currency:'CHF'}]) assert.equal(mcpTradeInput.safeParse({...trade,...patch}).success,false);
});
