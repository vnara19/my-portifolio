import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/lib/i18n/provider";
import { TransactionTable, type TransactionCategory } from "@/modules/portfolio/ui/transaction-table";
Object.assign(globalThis,{React});
for(const locale of ["en","pt-BR"] as const)test(`${locale} category columns remain relevant and empty tables remain accessible`,()=>{
 const render=(category:TransactionCategory)=>renderToStaticMarkup(<LanguageProvider locale={locale}><TransactionTable showNotes category={category} trades={[]} cashRows={[]} originals={[]} nativeEntries={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/></LanguageProvider>);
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
 const html=renderToStaticMarkup(<TransactionTable showNotes category="all" trades={[usd]} originals={[original]} nativeEntries={[native]} cashRows={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/>);
 assert.match(html,/EUR\s20\.00/);assert.match(html,/EUR\s202\.00/);assert.doesNotMatch(html,/\$242\.40/);
 for(const field of ["Quantity","Fill Price","Commission","Amount","Notes","Date"])assert.match(html,new RegExp(`aria-label="Edit ${field}"`));
 assert.match(html,/aria-label="Delete transaction"/);
 assert.doesNotMatch(html,/aria-label="Edit trade"/);
});

test("fill prices display cents while exact quantity and editable prices remain unchanged",()=>{
 const source={id:"precision",accountId:"account",accountLabel:"Broker",positionId:"position",monthId:"month",month:"2026-01",kind:"CONTRIBUTION" as const,occurredOn:"2026-01-02",quantity:0.00220442,unitPriceBrl:45535.79123456,amountBrl:100.38,transferId:null,baseCurrency:"USD",assetType:"crypto",quoteSymbol:"BTC",assetName:"Bitcoin",ticker:"BTC",note:null};
 const native={...source};const html=renderToStaticMarkup(<TransactionTable showNotes category="trades" trades={[source]} originals={[source]} nativeEntries={[native]} cashRows={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/>);
 assert.match(html,/USD\s45,535\.79/);assert.doesNotMatch(html,/45535\.79123456|45,535\.79123456/);assert.match(html,/0\.00220442/);
 assert.equal(source.unitPriceBrl,45535.79123456);assert.equal(source.quantity,0.00220442);
});

test('pension valuation uses recorded EUR amounts, literal notes and an editable fee in the common table',()=>{
 const entry={id:'pension',accountId:'account',accountLabel:'',positionId:'position',monthId:'month',month:'2026-01',kind:'INCOME' as const,occurredOn:'2026-01-02',quantity:100,unitPriceBrl:6,amountBrl:0,transferId:null,baseCurrency:'EUR',assetType:'pension',assetName:'Irish Pension',note:'Provider note',locked:true,pensionRecord:{id:'pension',eventId:'event',day:'2026-01-02',revision:'a',pensionKind:'valuation' as const,note:'Provider note',fx:'6',role:null,amount:'1100',fee:'10',kind:'INCOME' as const,quantity:'100',amountBrl:'0'}};
 const html=renderToStaticMarkup(<TransactionTable showNotes category="trades" trades={[entry]} originals={[entry]} nativeEntries={[entry]} cashRows={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/>);
 assert.match(html,/Provider note/);assert.match(html,/aria-label="Edit Fee already reflected in balance"/);assert.match(html,/aria-label="Edit Date"/);assert.match(html,/aria-label="Edit Amount"/);assert.doesNotMatch(html,/aria-label="Edit Quantity"|aria-label="Edit Fill Price"/);assert.match(html,/text-foreground/);
});


test('transaction notes are hidden by default without changing recorded notes',()=>{
 const entry={id:'note-test',accountId:'a',accountLabel:'',positionId:'p',monthId:'m',month:'2026-01',kind:'CONTRIBUTION' as const,occurredOn:'2026-01-02',quantity:1,unitPriceBrl:10,amountBrl:10,transferId:null,baseCurrency:'USD',assetName:'Treasury Bill',note:'Preserved private note'};
 const html=renderToStaticMarkup(<TransactionTable category="trades" trades={[entry]} originals={[entry]} nativeEntries={[entry]} cashRows={[]} cashActions={{onEdit:()=>{},onRemove:()=>{}}} dividendActions={{onEdit:()=>{},onRemove:()=>{}}} removing={false} onRemoveTrade={()=>{}} onSaved={()=>{}}/>);
 assert.match(html,/Show Notes/);assert.doesNotMatch(html,/Preserved private note|aria-label="Edit Notes"/);assert.equal(entry.note,'Preserved private note');
});
