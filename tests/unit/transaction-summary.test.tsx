import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LanguageProvider} from '@/lib/i18n/provider';
import {TransactionSummary} from '@/modules/portfolio/ui/transaction-summary';
import type {CashRow} from '@/modules/portfolio/application/get-cash-panel';
Object.assign(globalThis,{React});
for(const locale of ['en','pt-BR'] as const)test(`${locale} full-width transaction summaries cover every category`,()=>{
 const row={id:'cash:test:out',kind:'EXCHANGE',currency:'USD',amount:'-100',edit:{currency:'USD',amount:'100',toCurrency:'EUR',toAmount:'90',feeCurrency:'USD',fee:'1'}} as CashRow;
 const render=(category:React.ComponentProps<typeof TransactionSummary>['category'])=>renderToStaticMarkup(<LanguageProvider locale={locale}><TransactionSummary category={category} trades={[]} rows={[row]} data={{available:true,balances:[{currency:'USD',amount:'0'},{currency:'EUR',amount:'0'}],rows:[row]}} currency="all"/></LanguageProvider>);
 for(const category of ['all','trades','cash','dividends','conversions'] as const){const html=render(category);assert.match(html,/data-testid="transaction-summary"/);assert.doesNotMatch(html,/w-fit/);}
 const html=render('conversions');assert.match(html,/USD/);assert.match(html,/EUR/);assert.match(html,locale==='en'?/Sold/:/Vendido/);assert.match(html,locale==='en'?/Bought/:/Comprado/);assert.match(html,locale==='en'?/Fees/:/Taxas/);
 assert.match(render('dividends'),locale==='en'?/Payments/:/Pagamentos/);
});
