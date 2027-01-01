import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Prisma} from '../../src/generated/prisma/client';
import {confirmedClosingValues} from '../../src/modules/portfolio/application/historical-closing-values';
import type {MonthQuoteValue} from '../../src/modules/quotes/application/month-quote-values';
const date=(day:string)=>new Date(day),decimal=(n:number)=>new Prisma.Decimal(n);
const point=(symbol:string,day:string,value:number,baseCurrency='BRL')=>({symbol,quoteDate:date(day),valueBrl:decimal(value),baseCurrency});
const stored=(manual=false,instrumentType='ETF',day:string|null='2026-12-20'):MonthQuoteValue=>({symbol:'ETF',manual,instrumentType,baseCurrency:'BRL',valueBrl:decimal(10),quoteDate:day?date(day):null,carriedFrom:null});
test('current holiday valuation prefers a confirmed prior-session close to an older carried snapshot',()=>{
 const result=confirmedClosingValues(date('2027-01-01'),[point('ETF','2026-12-31',25)],['ETF'],new Map([['ETF',stored()]]));
 assert.equal(result.get('ETF'),25);
});
test('explicit manual prices and a newer current quote remain authoritative',()=>{
 const rows=[point('ETF','2026-12-31',25)];
 assert.equal(confirmedClosingValues(date('2027-01-01'),rows,['ETF'],new Map([['ETF',stored(true)]])).size,0);
 assert.equal(confirmedClosingValues(date('2027-01-01'),rows,['ETF'],new Map([['ETF',stored(false,'ETF','2027-01-01')]])).size,0);
 assert.equal(confirmedClosingValues(date('2027-01-01'),rows,['ETF'],new Map([['ETF',stored(true,'CARRIED',null)]])).get('ETF'),25);
});
test('confirmed close conversion uses observed and valuation-day FX without using future prices',()=>{
 const result=confirmedClosingValues(date('2027-01-01'),[point('ETF','2026-12-31',120,'EUR'),point('EUR','2026-12-31',6),point('EUR','2027-01-01',6.3),point('ETF','2027-01-02',999,'EUR')],['ETF']);
 assert.equal(result.get('ETF'),126);
});
test('stale prices or missing currency coverage never fabricate a close',()=>{
 assert.equal(confirmedClosingValues(date('2027-01-10'),[point('ETF','2026-12-31',25)],['ETF']).size,0);
 assert.equal(confirmedClosingValues(date('2027-01-01'),[point('ETF','2026-12-31',25,'EUR')],['ETF']).size,0);
});
