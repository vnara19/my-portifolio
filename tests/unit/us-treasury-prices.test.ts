import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseUsTreasuryPrices} from '../../src/modules/quotes/domain/us-treasury-prices';
const head='<h2>Prices For: December 4, 2026</h2><table><tr><th>CUSIP</th><th>SECURITY TYPE</th><th>RATE</th><th>MATURITY DATE</th><th>CALL DATE</th><th>BUY</th><th>SELL</th><th>END OF DAY</th></tr>';
const row='<tr><td>91282CJE2</td><td>MARKET BASED NOTE</td><td>5.000%</td><td>10/31/2027</td><td></td><td>101.1</td><td>100.950000</td><td>101.05</td></tr>';
test('official reference preserves SELL bid, date and price basis rather than buy/yield/EOD',()=>{
 const prices=parseUsTreasuryPrices(head+row+'</table>','2026-12-04');
 assert.equal(prices.length,1);assert.equal(prices[0].referenceBidPer100,'100.950000');
 assert.equal(prices[0].quoteDate,'2026-12-04');assert.equal(prices[0].maturityDate,'2027-10-31');assert.equal(prices[0].couponRate,'5.000');assert.equal(prices[0].type,'Note');
});
test('missing, zero, invalid, matured and future data never become a valid current price',()=>{
 assert.deepEqual(parseUsTreasuryPrices('Current day prices are not available yet.','2026-12-04'),[]);
 assert.equal(parseUsTreasuryPrices(head+row.replace('100.950000','0')+'</table>','2026-12-04').length,0);
 assert.equal(parseUsTreasuryPrices(head+row.replace('10/31/2027','10/31/2025')+'</table>','2026-12-04').length,0);
 assert.throws(()=>parseUsTreasuryPrices(head+row+'</table>','2026-12-03'));
 assert.throws(()=>parseUsTreasuryPrices(head+row+'</table>','2026-12-20'));
 assert.throws(()=>parseUsTreasuryPrices(head.replace('SELL','YIELD')+row+'</table>','2026-12-04'));
 assert.throws(()=>parseUsTreasuryPrices(head+row+row+'</table>','2026-12-04'));
});

test('official English date variants resolve to the same UTC quote day',()=>{
 assert.equal(parseUsTreasuryPrices(head.replace('December 4, 2026','2026 Dec 4')+row+'</table>','2026-12-04')[0].quoteDate,'2026-12-04');
});

test('pre-publication fallback uses only the official anonymous form and validates its redirect',async()=>{
 const {readUsTreasuryPrices}=await import('../../src/modules/quotes/infrastructure/us-treasury-prices');
 const original=globalThis.fetch;let calls=0;
 const asOf=new Date().toISOString().slice(0,10);
 let prior=new Date(Date.parse(asOf)-86400000).toISOString().slice(0,10);
 while([0,6].includes(new Date(prior).getUTCDay()))prior=new Date(Date.parse(prior)-86400000).toISOString().slice(0,10);
 const heading=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(prior));
 try{
  globalThis.fetch=async(input,init)=>{
   const url=String(input);calls++;
   if(calls===1)return new Response('Current day prices are not available yet.');
   if(calls===2)return new Response('<input name="priceDate" value="'+prior+'"/><input name="_csrf" value="public-form-token"/>',{headers:{'set-cookie':'PUBLIC_SESSION=anonymous; Path=/; Secure'}});
   if(calls===3){assert.equal(init?.method,'POST');assert.equal(new Headers(init?.headers).get('cookie'),'PUBLIC_SESSION=anonymous');assert.ok(String(init?.body).includes(`priceDate=${prior}`));return new Response(null,{status:302,headers:{location:'/GA-FI/FedInvest/securityPriceDetail'}});}
   assert.equal(new URL(url).pathname,'/GA-FI/FedInvest/securityPriceDetail');return new Response(head.replace('December 4, 2026',heading)+row+'</table>');
  };
  const prices=await readUsTreasuryPrices(asOf);assert.equal(prices[0].quoteDate,prior);assert.equal(calls,4);
 }finally{globalThis.fetch=original;}
});
