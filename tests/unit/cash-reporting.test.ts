import assert from "node:assert/strict";
import { test } from "node:test";
import { realizedHistoryWithCash, cashGains, cashValue, cashValuationFx, portfolioWithCash, type CashFx } from "@/modules/portfolio/domain/cash-reporting";
import { timeWeightedReturns } from "@/modules/portfolio/domain/time-weighted-return";
import type { CashLeg } from "@/modules/portfolio/domain/cash-ledger";
const leg = (id: string, day: string, amount: string, external = false, currency: CashLeg["currency"] = "USD", order = 0): CashLeg => ({ id, day, amount, external, currency, order });
const identity: CashFx = (from, to) => from === to ? 1 : from === "USD" && to === "BRL" ? 5 : from === "BRL" && to === "USD" ? .2 : null;
test("deposit and fee-inclusive purchase retain the fee as a loss; funding is counted once", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1), leg("buy", "2026-01-01", "-100")];
  const result = portfolioWithCash([{ day: "2026-01-01", value: 99, flow: 100 }], legs, "USD", identity);
  assert.equal(result[0].inflow, 100); assert.equal(result[0].value, 99);
  assert.ok(Math.abs(timeWeightedReturns(result).at(-1)!.percent! + 1) < 1e-10);
});
test("sale, retained proceeds and reinvestment do not create external funding or reset TWR", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1), leg("buy", "2026-01-01", "-100"), leg("sale", "2026-01-02", "120"), leg("reinvest", "2026-01-03", "-120")];
  const result = portfolioWithCash([{ day: "2026-01-01", value: 100, flow: 100 }, { day: "2026-01-02", value: 0, flow: -120 }, { day: "2026-01-03", value: 120, flow: 120 }], legs, "USD", identity);
  assert.deepEqual(result.map(row => row.flow), [100, 0, 0]);
  assert.deepEqual(result.map(row => row.value), [100, 120, 120]);
  assert.ok(Math.abs(timeWeightedReturns(result).at(-1)!.percent! - 20) < 1e-10);
});
test("a confirmed coupon is internal income, not a personal contribution", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1), leg("buy", "2026-01-01", "-100"), leg("coupon", "2026-01-02", "5")];
  const result = portfolioWithCash([{ day: "2026-01-01", value: 100, flow: 100 }, { day: "2026-01-02", value: 100, flow: -5 }], legs, "USD", identity);
  assert.equal(result[1].value, 105); assert.equal(result[1].flow, 0);
  assert.ok(Math.abs(timeWeightedReturns(result).at(-1)!.percent! - 5) < 1e-10);
});
test("cash remains in native units while reporting FX drives gain and releases average cost", () => {
  const fx: CashFx = (from, to, day) => from === to ? 1 : from === "BRL" && to === "USD" ? day === "2026-01-01" ? .2 : .25 : null;
  const legs = [leg("deposit", "2026-01-01", "100", true, "BRL", -1), leg("spent", "2026-01-02", "-40", false, "BRL")];
  assert.equal(cashValue(legs, "2026-01-02", "BRL", fx), 60);
  assert.equal(cashValue(legs, "2026-01-02", "USD", fx), 15);
  assert.deepEqual(cashGains(legs, "2026-01-02", "USD", fx), { realized: 2, unrealized: 3, total: 5, remainingCost: 12 });
});
test("missing FX invalidates foreign cash valuation, while matching native cash needs no FX", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true)];
  const fx: CashFx = (from, to) => from === to ? 1 : null;
  assert.equal(cashValue(legs, "2026-01-01", "EUR", fx), null);
  assert.equal(cashValue(legs, "2026-01-01", "USD", fx), 100);
});
test("cash withdrawals are external and do not manufacture a loss", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1), leg("withdraw", "2026-01-02", "-100", true)];
  const result = portfolioWithCash([{ day: "2026-01-01", value: 0, flow: 0 }, { day: "2026-01-02", value: 0, flow: 0 }], legs, "USD", identity);
  assert.equal(result[1].outflow, 100); assert.equal(timeWeightedReturns(result).at(-1)?.percent, 0);
});
test("an unfavorable executed exchange and its fee reconcile to the actual cash loss", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1), leg("cash:fx:out", "2026-01-02", "-100"), leg("cash:fx:in", "2026-01-02", "480", false, "BRL", 1), leg("cash:fx:fee", "2026-01-02", "-2", false, "BRL", 2)];
  assert.equal(cashValue(legs, "2026-01-02", "USD", identity), 95.6);
  assert.equal(cashGains(legs, "2026-01-02", "USD", identity)?.total, -4.4);
});
test("monthly cash uses the portfolio's FX reference without changing native units or acquisition FX", () => {
  const legs = [leg("deposit", "2026-01-01", "100", true, "USD", -1)];
  const fx = cashValuationFx({ USD: 6, EUR: 7 }, identity, "2026-01-02");
  assert.equal(cashValue(legs, "2026-01-02", "USD", fx), 100);
  assert.equal(cashValue(legs, "2026-01-02", "BRL", fx), 600);
  assert.equal(fx("USD", "BRL", "2026-01-01", legs[0]), 5);
});
test("three native cash balances enter NAV once in every reporting currency while acquisition FX remains dated", () => {
  const legs = [leg("usd", "2026-01-01", "100", true, "USD", -1), leg("eur", "2026-01-01", "50", true, "EUR", -1), leg("brl", "2026-01-01", "200", true, "BRL", -1), leg("buy", "2026-01-02", "-20", false, "USD")];
  const original = JSON.stringify(legs);
  const fx: CashFx = (from, to, day) => {
    const rates = day === "2026-01-01" ? { USD: 5, EUR: 6, BRL: 1 } : { USD: 4, EUR: 8, BRL: 1 };
    return rates[from] / rates[to];
  };
  // Remaining cash: USD 80, EUR 50, BRL 200 = BRL 920 at current FX.
  for (const [currency, expected] of [["BRL", 920], ["USD", 230], ["EUR", 115]] as const) {
    assert.equal(cashValue(legs, "2026-01-02", currency, fx), expected);
    const result = portfolioWithCash([{ day: "2026-01-01", value: 0, flow: 0 }, { day: "2026-01-02", value: fx("USD", currency, "2026-01-02")! * 20, flow: 0 }], legs, currency, fx);
    assert.equal(result[1].value, expected + fx("USD", currency, "2026-01-02")! * 20);
    assert.equal(result[1].flow, 0, "The security purchase is internal to portfolio NAV.");
  }
  assert.deepEqual(cashGains(legs, "2026-01-02", "BRL", fx), { realized: -20, unrealized: 20, total: 0, remainingCost: 900 });
  assert.equal(cashGains(legs, "2026-01-02", "USD", fx)?.total, 50);
  assert.equal(JSON.stringify(legs), original, "Changing reporting currency never rewrites cash units or transactions.");
});

 test("realized profit history includes cash FX on spending day without changing investment realization", () => {
 const legs: CashLeg[] = [
 {id:"deposit",day:"2026-01-01",currency:"EUR",amount:"10",external:true,order:0},
 {id:"trade",day:"2026-01-02",currency:"EUR",amount:"-4",external:false,order:1},
 ];
 const rates: CashFx = (from,to,day) => from===to?1:day==="2026-01-01"?2:2.5;
 assert.deepEqual(realizedHistoryWithCash([{day:"2026-01-03",value:7}],legs,"2026-01-03","USD",rates),[
 {day:"2026-01-01",value:0},{day:"2026-01-02",value:2},{day:"2026-01-03",value:9},
 ]);
 assert.deepEqual(realizedHistoryWithCash([],legs,"2026-01-03","USD",()=>null),[]);
 });


test('cash unrealized amounts per currency preserve confirmed zero and reconcile with aggregate FX gains',()=>{
 const legs=[leg('usd','2026-01-01','100',true,'USD'),leg('eur','2026-01-01','100',true,'EUR'),leg('brl','2026-01-01','100',true,'BRL')];
 const rates:CashFx=(from,to,day)=>to!=='USD'?null:from==='USD'?1:from==='EUR'?(day==='2026-01-01'?1.1:1.2):(day==='2026-01-01'?.2:.18);
 const values=['USD','EUR','BRL'].map(code=>cashGains(legs.filter(row=>row.currency===code),'2026-01-31','USD',rates)?.unrealized);
 assert.equal(values[0],0);assert.ok(Math.abs(values[1]!-10)<1e-8);assert.ok(Math.abs(values[2]!+2)<1e-8);
 assert.ok(Math.abs(values.reduce<number>((sum,v)=>sum+(v??0),0)-cashGains(legs,'2026-01-31','USD',rates)!.unrealized)<1e-8);
 assert.equal(cashGains(legs.filter(row=>row.currency==='EUR'),'2026-01-31','USD',()=>null),null);
});
