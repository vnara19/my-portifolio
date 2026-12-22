import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/lib/i18n/provider";
import { TransactionTable, type TransactionCategory } from "@/modules/portfolio/ui/transaction-table";
Object.assign(globalThis,{React});
for(const locale of ["en","pt-BR"] as const)test(`${locale} category columns remain relevant and empty tables remain accessible`,()=>{
 const render=(category:TransactionCategory)=>renderToStaticMarkup(<LanguageProvider locale={locale}><TransactionTable category={category} trades={[]} cashRows={[]} originals={[]} nativeEntries={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/></LanguageProvider>);
 const all=render("all"),cash=render("cash"),trades=render("trades"),conversions=render("conversions");
 assert.match(all,locale==="en"?/Cash Balance|Cash balance/:/Saldo em Caixa/);
 assert.match(all,locale==="en"?/Fill Price/:/Preço Executado/);
 assert.doesNotMatch(cash,locale==="en"?/Fill Price|Quantity/:/Preço Executado|Quantidade/);
 assert.doesNotMatch(conversions,locale==="en"?/Cash Balance|Cash balance|Quantity/:/Saldo em Caixa|Quantidade/);
 assert.match(trades,locale==="en"?/Commission/:/Taxa da Operação/);
 assert.match(cash,locale==="en"?/Notes/:/Notas/);
 assert.match(all,/data-testid="workspace-transactions"/);
});

test("execution cells show native amounts and preserve captured FX rather than reporting USD prices",()=>{
 const original={id:"trade",accountId:"account",accountLabel:"Broker",positionId:"position",monthId:"month",month:"2026-01",kind:"CONTRIBUTION" as const,occurredOn:"2026-01-02",quantity:10,unitPriceBrl:120,amountBrl:1212,transferId:null,baseCurrency:"EUR",assetType:"eu-market",quoteSymbol:"TEST",assetName:"Test fund",note:"Purchase: 10 × EUR 20; commission EUR 2; FX 6 BRL/EUR. Settlement rounded to cents."};
 const native={...original,unitPriceBrl:20,amountBrl:202},usd={...original,unitPriceBrl:24,amountBrl:242.4};
 const html=renderToStaticMarkup(<TransactionTable category="all" trades={[usd]} originals={[original]} nativeEntries={[native]} cashRows={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/>);
 assert.match(html,/EUR\s20\.00/);assert.match(html,/EUR\s202\.00/);assert.doesNotMatch(html,/\$242\.40/);
 for(const field of ["Quantity","Fill Price","Commission","Amount","Notes","Date"])assert.match(html,new RegExp(`aria-label="Edit ${field}"`));
 assert.match(html,/aria-label="Delete transaction"/);
 assert.doesNotMatch(html,/aria-label="Edit trade"/);
});
