import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {LanguageProvider} from '@/lib/i18n/provider';
import {PaymentCoverageList} from '@/modules/portfolio/ui/upcoming-payments';
Object.assign(globalThis,{React});
for(const locale of ['en','pt-BR'] as const)test(`${locale} compact coverage keeps availability distinctions and excludes inapplicable assets`,()=>{
 const html=renderToStaticMarkup(<LanguageProvider locale={locale}><PaymentCoverageList coverage={[{name:'Apple',status:'covered'},{name:'Fund',status:'unavailable'},{name:'Bitcoin',status:'not-applicable'}]}/></LanguageProvider>);
 assert.match(html,/Apple/);assert.match(html,/Fund/);assert.doesNotMatch(html,/Bitcoin/);
 assert.match(html,locale==='en'?/title="Calendar Available"/:/title="Calendário Disponível"/);
 assert.match(html,locale==='en'?/>Available</:/>Disponível</);assert.match(html,locale==='en'?/>Unavailable</:/>Indisponível</);
});
