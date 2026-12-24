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
test('cash rows convert balances once for display and weight includes investments and cash',()=>{const html=render();assert.match(html,/USD\s120\.00/);assert.match(html,/50\.0%/);assert.equal((html.match(/data-testid="cash-holding-row"/g)||[]).length,1);assert.match(html,/—/);assert.match(render({native:true}),/EUR\s100\.00/);});
test('zero cash shares the closed control and respects currency and investment filters',()=>{assert.equal((render({showZero:true}).match(/data-testid="cash-holding-row"/g)||[]).length,2);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,classes:['Cripto']}}),/cash-holding-row/);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,currencies:['BRL']}}),/cash-holding-row/);assert.doesNotMatch(render({filters:{...EMPTY_FILTERS,search:'Bitcoin'}}),/cash-holding-row/);});
test('missing FX never becomes a fabricated cash value or weight',()=>{const html=render({eurRate:null});assert.doesNotMatch(html,/120\.00|50\.00%/);assert.equal((html.match(/—/g)||[]).length,3);});
