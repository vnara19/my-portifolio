import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {CashBalances} from '../../src/modules/portfolio/ui/cash-panel';
import {CurrencySettingsProvider} from '../../src/modules/portfolio/ui/currency-settings-context';
import type {CashPanelData} from '../../src/modules/portfolio/application/get-cash-panel';
Object.assign(globalThis,{React});
test('empty cash displays zero for each enabled currency, without an empty-state sentence',()=>{
 for(const enabled of [['USD'],['BRL','EUR'],['USD','EUR','BRL']] as const){
  const html=renderToStaticMarkup(<CurrencySettingsProvider settings={{enabled:[...enabled],locked:[]}}><CashBalances data={{available:true,balances:[]} as unknown as CashPanelData}/></CurrencySettingsProvider>);
  for(const code of ['USD','EUR','BRL'])assert.equal(html.includes(code),enabled.some(value=>value===code));
  assert.doesNotMatch(html,/No cash balance|Sem saldo/);assert.match(html,/0[.,]00/);
 }
});
