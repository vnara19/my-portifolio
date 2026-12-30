import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/lib/i18n/provider";
import { CashHoldingRows } from "@/modules/portfolio/ui/cash-holding-rows";
import { POSITION_COLUMNS } from "@/modules/portfolio/ui/holding-table-columns";
const EMPTY_FILTERS={classes:[],subclasses:[],markets:[],types:[],currencies:[],maturities:[],search:""};
Object.assign(globalThis,{React});
const data={available:true,balances:[{currency:"EUR" as const,amount:"100"},{currency:"USD" as const,amount:"0"}],rows:[]};
function render(overrides:Partial<React.ComponentProps<typeof CashHoldingRows>>={}){return renderToStaticMarkup(<LanguageProvider locale="en"><table><tbody><CashHoldingRows data={data} columns={POSITION_COLUMNS.filter(c=>['totalBrl','share','unrealized'].includes(c.id))} native={false} showZero={false} reportingCurrency="USD" usdRate={5} eurRate={6} totalBrl={1200} filters={EMPTY_FILTERS} {...overrides}/></tbody></table></LanguageProvider>);}
test('cash rows convert balances once for display and weight includes investments and cash',()=>{const html=render();assert.match(html,/USD\s120\.00/);assert.match(html,/50\.0%/);assert.equal((html.match(/data-testid="cash-holding-row"/g)||[]).length,1);assert.match(html,/USD\s0\.00/);assert.match(html,/Data unavailable; displayed as zero/);assert.match(render({native:true}),/EUR\s100\.00/);});
test('zero cash shares the closed control and respects currency and investment filters',()=>{assert.equal((render({showZero:true}).match(/data-testid="cash-holding-row"/g)||[]).length,2);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,classes:['Cripto']}}),/cash-holding-row/);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,currencies:['BRL']}}),/cash-holding-row/);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,search:'Bitcoin'}}),/cash-holding-row/);});
test('missing FX retains unavailable semantics behind the requested zero placeholder',()=>{const html=render({eurRate:null});assert.doesNotMatch(html,/120\.00|50\.00%/);assert.doesNotMatch(html,/—/);assert.equal((html.match(/aria-label="Data unavailable; displayed as zero./g)||[]).length,3);});

test('cash identity has class blue, a currency badge and full name; quantity has no currency prefix',()=>{
 const html=render({columns:POSITION_COLUMNS.filter(c=>['quantity','currency'].includes(c.id))});
 assert.match(html,/background-color:#56b4e9/);assert.match(html,/>EUR<\/span>/);assert.match(html,/>Euro<\/span>/);assert.match(html,/src="\/currency-flags\/eur.svg"/);assert.doesNotMatch(html,/>Cash<\/button>/);
 assert.match(html,/data-label="Quantity"[^>]*>100<\/td>/);assert.doesNotMatch(html,/data-label="Quantity"[^>]*>EUR/);
});

test('all numeric optional cash columns follow the same zero display policy and retain real unit price',()=>{
 const columns=POSITION_COLUMNS.filter(c=>c.format!=='text');
 const html=render({columns,native:true});
 assert.doesNotMatch(html,/—/);
 assert.match(html,/data-label="Last Price"[^>]*>EUR\s1\.00<\/td>/);
 assert.match(html,/data-label="Unrealized Gain \(USD\)"[^>]*text-muted-foreground[^>]*>EUR\s0\.00<\/td>/);
});

test('all cash currency names are localized and use bundled country or region flags',()=>{
 const html=renderToStaticMarkup(<LanguageProvider locale="pt-BR"><table><tbody><CashHoldingRows data={{available:true,balances:[{currency:'USD',amount:'1'},{currency:'EUR',amount:'1'},{currency:'BRL',amount:'1'}],rows:[]}} columns={[]} native showZero reportingCurrency="USD" usdRate={5} eurRate={6} totalBrl={12} filters={EMPTY_FILTERS}/></tbody></table></LanguageProvider>);
 for(const name of ['Dólar Americano','Euro','Real Brasileiro'])assert.ok(html.includes(name));
 for(const code of ['usd','eur','brl'])assert.ok(html.includes(`/currency-flags/${code}.svg`));
 assert.doesNotMatch(html,/Brazilian Real|US Dollar|https:\/\//);
 assert.equal((html.match(/data-holding-identity/g)||[]).length,3);
});
