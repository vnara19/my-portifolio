import { test } from "node:test";
import assert from "node:assert/strict";
import { assetCashCurrency, parseEnabledCurrencies, validateCurrencySelection } from "@/modules/portfolio/domain/currency-settings";
import { transactionCashRows } from "@/modules/portfolio/domain/transaction-groups";
test("enabled currencies are explicit and cannot remove a used/reporting currency", () => {
  assert.deepEqual(parseEnabledCurrencies(["EUR","USD"]), ["USD","EUR"]);
  for (const invalid of [[],["CHF"],["USD","EUR","BRL","CHF"],null]) assert.equal(parseEnabledCurrencies(invalid), null);
  assert.throws(() => validateCurrencySelection(["USD"],["USD","EUR"]), /EUR cannot be disabled/);
  assert.doesNotThrow(() => validateCurrencySelection(["USD","EUR"],["USD"]));
});
test("listing market is independent of payment currency and crypto uses USD", () => {
  assert.equal(assetCashCurrency("USD","eu-market"),"USD");
  assert.equal(assetCashCurrency("EUR","eu-market"),"EUR");
  assert.equal(assetCashCurrency("BTC","crypto"),"USD");
  assert.equal(assetCashCurrency("BRL","fixed-income"),"BRL");
});
test("an exchange appears once in All while its three legs remain available for cash balances", () => {
  const rows=[{id:"cash:1",kind:"DEPOSIT"},{id:"cash:2:out",kind:"EXCHANGE"},{id:"cash:2:in",kind:"EXCHANGE"},{id:"cash:2:fee",kind:"EXCHANGE"},{id:"cash:3",kind:"DIVIDEND"}];
  assert.equal(transactionCashRows(rows).length,3); assert.equal(rows.length,5);
});
