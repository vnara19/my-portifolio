import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Prisma} from '@/generated/prisma/client';
import {tradeReportingFx,type ReportingFxSeries} from '@/modules/portfolio/domain/trade-reporting-fx';
import {portfolioGains,type GainComposition} from '@/modules/portfolio/domain/portfolio-gains';

const acquisition = {USD:5,EUR:6,BRL:1};
const valuation = {USD:5.5,EUR:6.05,BRL:1};
const day='2025-01-03';
const point=(rate:number)=>({day,rate:new Prisma.Decimal(rate),provider:'fixture',fetchedAt:new Date(day)});
const series:ReportingFxSeries={USD:[point(5)],EUR:[point(6)]};
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

for(const native of ['USD','EUR','BRL'] as const){
 for(const reference of ['USD','EUR','BRL'] as const){
  test(`${native} holding in ${reference}: historical basis, price effect, FX and fees reconcile`,()=>{
   const fx=tradeReportingFx(day,`FX ${acquisition[native]} BRL/${native}.`,reference,series)!;
   assert.ok(fx);
   const nativeCost=202; // 2 units at 100, plus 2 native commission.
   const currentNativeValue=220; // 2 units at 110.
   const basis=nativeCost*acquisition[native]/acquisition[reference];
   const value=currentNativeValue*valuation[native]/valuation[reference];
   const parts:GainComposition[]=[];
   const result=portfolioGains([{holding:'holding',kind:'CONTRIBUTION',quantity:2,
    amountBrl:nativeCost*acquisition[native],feeBrl:2*acquisition[native],usdRate:fx.divisor,transferId:null,
    nativePurchase:{currency:native,price:100,usdPerUnit:fx.nativeRate!}}],
    [{holding:'holding',quantity:2,valueUsd:value,native:{currency:native,total:currentNativeValue}}],undefined,undefined,c=>parts.push(c));
   const part=parts[0];assert.ok(part);
   close(part.costUsd,basis);
   close(result.unrealizedUsd!,Number((value-basis).toFixed(2)));
   close(result.unrealizedPercent!,(value-basis)/basis*100);
   close(part.priceUsd,Number((20*acquisition[native]/acquisition[reference]).toFixed(2)));
   close(part.fxUsd,Number((value-currentNativeValue*acquisition[native]/acquisition[reference]).toFixed(2)));
   close(part.priceUsd+part.fxUsd+part.adjustmentUsd,part.totalUsd);
   if(native===reference){close(part.fxUsd,0);close(part.totalUsd,18);}
  });
 }
}

test('an unchanged native price can gain or lose solely through FX',()=>{
 const result=(reference:'USD'|'EUR'|'BRL')=>{
  const fx=tradeReportingFx(day,'FX 6 BRL/EUR.',reference,series)!;
  return portfolioGains([{holding:'a',kind:'CONTRIBUTION',quantity:1,amountBrl:600,usdRate:fx.divisor,transferId:null}],
   [{holding:'a',quantity:1,valueUsd:100*valuation.EUR/valuation[reference]}]);
 };
 close(result('EUR').unrealizedUsd!,0);
 close(result('USD').unrealizedUsd!,-10);
 close(result('BRL').unrealizedUsd!,5);
});

test('a reference change cannot fill missing trade FX from future observations',()=>{
 const future={USD:[{...point(5),day:'2025-01-06'}],EUR:[{...point(6),day:'2025-01-06'}]};
 assert.equal(tradeReportingFx(day,'FX 6 BRL/EUR.','USD',future),null);
 assert.equal(tradeReportingFx('2025-01-20','FX 6 BRL/EUR.','USD',series),null);
 assert.equal(tradeReportingFx(day,'FX 6 BRL/EUR.','EUR',future)?.nativeRate?.toNumber(),1);
 assert.equal(tradeReportingFx(day,'FX 6 BRL/EUR.','BRL',future)?.divisor.toNumber(),1);
});

test('benchmark is converted before returns and requires comparable dated reference legs',async()=>{
 const {benchmarkInReference}=await import('@/modules/portfolio/domain/benchmark-reporting');
 const points=[{day:'2026-01-02',value:100},{day:'2026-01-05',value:100}];
 const usd=[{day:'2026-01-02',rate:5,provider:'ecb'},{day:'2026-01-05',rate:6,provider:'ecb'}];
 const eur=[{day:'2026-01-02',rate:6,provider:'ecb'},{day:'2026-01-05',rate:6,provider:'ecb'}];
 const dollars=benchmarkInReference(points,'USD',usd,eur)!;
 const euros=benchmarkInReference(points,'EUR',usd,eur)!;
 const reais=benchmarkInReference(points,'BRL',usd,[])!;
 close(dollars[1].value/dollars[0].value-1,0);
 close(euros[1].value/euros[0].value-1,.2);
 close(reais[1].value/reais[0].value-1,.2);
 assert.equal(benchmarkInReference(points,'EUR',usd,eur.map(p=>({...p,provider:'other'}))),null);
 assert.equal(benchmarkInReference([{day:'2026-01-30',value:100}],'BRL',usd,[]),null);
});

test('native reference history requires only the economically necessary FX legs',async()=>{
 const {reportingUnitHistory}=await import('@/modules/portfolio/domain/trade-reporting-fx');
 const euros=reportingUnitHistory({USD:[],EUR:[point(6)]},'EUR');
 assert.equal(euros.find(p=>p.currency==='BRL')?.usdPerUnit,1/6);
 assert.ok(!euros.some(p=>p.currency==='USD'));
 const reais=reportingUnitHistory({USD:[],EUR:[point(6)]},'BRL');
 assert.equal(reais.find(p=>p.currency==='EUR')?.usdPerUnit,6);
 assert.ok(!reais.some(p=>p.currency==='USD'));
 const mismatch=reportingUnitHistory({USD:[point(5)],EUR:[{...point(6),provider:'other'}]},'EUR');
 assert.ok(!mismatch.some(p=>p.currency==='USD'));
});
