import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AppRouterContext,type AppRouterInstance} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {LanguageProvider} from '@/lib/i18n/provider';
import {WorkspaceRecordsTabs} from '@/modules/portfolio/ui/workspace-records-tabs';
Object.assign(globalThis,{React});
const router={refresh(){}} as AppRouterInstance;
for(const locale of ['en','pt-BR'] as const)test(`${locale} upload/download sit beside primary tabs and appear in both Holdings and Transactions`,()=>{
 const render=(value:'holdings'|'transactions')=>renderToStaticMarkup(<AppRouterContext value={router}><LanguageProvider locale={locale}><WorkspaceRecordsTabs value={value} onChange={()=>undefined}/></LanguageProvider></AppRouterContext>);
 const holdings=render('holdings');assert.match(holdings,/transaction-file-controls/);assert.match(holdings,/aria-label="Upload"/);assert.match(holdings,/aria-label="Download"/);
 const transactions=render('transactions');assert.match(transactions,/workspace-record-navigation/);
 assert.match(transactions,/<\/div><div[^>]*data-testid="transaction-file-controls"/);
 assert.match(transactions,/aria-label="Upload"/);assert.match(transactions,/aria-label="Download"/);
});
