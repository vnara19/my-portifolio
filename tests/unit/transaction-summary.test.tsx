import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LanguageProvider} from '@/lib/i18n/provider';
import {CurrencySettingsProvider} from '@/modules/portfolio/ui/currency-settings-context';
import {TransactionSummary} from '@/modules/portfolio/ui/transaction-summary';
import type {CashRow} from '@/modules/portfolio/application/get-cash-panel';
Object.assign(globalThis,{React});
for(const locale of ['en','pt-BR'] as const)test(`${locale} full-width transaction summaries cover every category`,()=>{
 const row={id:'cash:test:out',kind:'EXCHANGE',currency:'USD',amount:'-100',edit:{currency:'USD',amount:'100',toCurrency:'EUR',toAmount:'90',feeCurrency:'USD',fee:'1'}} as CashRow;
 const render=(category:React.ComponentProps<typeof TransactionSummary>['category'])=>renderToStaticMarkup(<LanguageProvider locale={locale}><TransactionSummary category={category} trades={[]} rows={[row]} currency="all"/></LanguageProvider>);
 for(const category of ['all','trades','cash','dividends','conversions'] as const){const html=render(category);assert.match(html,/data-testid="transaction-summary"/);assert.doesNotMatch(html,/w-fit/);}
 const html=render('conversions');assert.match(html,/USD/);assert.match(html,/EUR/);assert.match(html,locale==='en'?/Sold/:/Vendido/);assert.match(html,locale==='en'?/Bought/:/Comprado/);assert.match(html,locale==='en'?/Fees/:/Taxas/);
 assert.match(render('dividends'),locale==='en'?/Payments/:/Pagamentos/);
});

test('conversion summaries retain enabled currencies with zero totals without invented cash',()=>{
 const render=(rows:CashRow[])=>renderToStaticMarkup(<LanguageProvider locale="en"><TransactionSummary category="conversions" trades={[]} rows={rows} currency="all"/></LanguageProvider>);
 const empty=render([]);for(const code of ['USD','EUR','BRL'])assert.ok(empty.includes(code));assert.match(empty,/0\.00/);assert.doesNotMatch(empty,/No conversions/);
 const first={id:'cash:first:out',kind:'EXCHANGE',currency:'USD',edit:{currency:'USD',amount:'100',toCurrency:'EUR',toAmount:'90',feeCurrency:'USD',fee:'0'}} as CashRow;
 const second={id:'cash:second:out',kind:'EXCHANGE',currency:'EUR',edit:{currency:'EUR',amount:'10',toCurrency:'BRL',toAmount:'60',feeCurrency:'EUR',fee:'0'}} as CashRow;
 const two=render([first]);assert.match(two,/USD/);assert.match(two,/EUR/);assert.match(two,/BRL/);
 const three=render([first,second]);for(const code of ['USD','EUR','BRL'])assert.ok(three.includes(code));
 assert.match(three,/60\.00/);
});

test('disabled and filtered currencies do not create conversion cards',()=>{
 const render=(currency:string)=>renderToStaticMarkup(<CurrencySettingsProvider settings={{enabled:['USD','EUR'],locked:[]}}><TransactionSummary category="conversions" trades={[]} rows={[]} currency={currency}/></CurrencySettingsProvider>);
 assert.doesNotMatch(render('all'),/BRL/);
 const filtered=render('EUR');assert.match(filtered,/EUR/);assert.doesNotMatch(filtered,/USD|BRL/);
});

for(const enabled of [['BRL'],['EUR','BRL'],['USD','EUR','BRL']] as const)test(`cash and conversion cards follow ${enabled.length} enabled currencies`,()=>{
 const render=(category:'cash'|'conversions')=>renderToStaticMarkup(<LanguageProvider locale="en"><CurrencySettingsProvider settings={{enabled:[...enabled],locked:[]}}><TransactionSummary category={category} trades={[]} rows={[]} currency="all"/></CurrencySettingsProvider></LanguageProvider>);
 for(const code of ['USD','EUR','BRL'])assert.equal(render('cash').includes(`>${code}</dt>`),enabled.some(value=>value===code));
 assert.match(render('cash'),/0\.00/);
 if(enabled.length===1)assert.doesNotMatch(render('conversions'),/<section/);
 else for(const code of ['USD','EUR','BRL'])assert.equal(render('conversions').includes(`>${code}</dt>`),enabled.some(value=>value===code));
});
