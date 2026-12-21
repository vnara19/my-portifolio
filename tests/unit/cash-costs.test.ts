import assert from "node:assert/strict";
import test from "node:test";
import { Prisma, type CashMovement } from "@/generated/prisma/client";
import { cashMovementLegs } from "@/modules/portfolio/application/cash";
import { replayCash, type CashLeg } from "@/modules/portfolio/domain/cash-ledger";
import { cashGains, portfolioWithCash } from "@/modules/portfolio/domain/cash-reporting";
import { cashHistoryTotals } from "@/modules/portfolio/domain/cash-history";
import { timeWeightedReturns } from "@/modules/portfolio/domain/time-weighted-return";

for (const currency of ["USD", "EUR", "BRL"] as const) test(`${currency} taxes and fees reduce cash and performance without creating a withdrawal`, () => {
  const row = { id: "cost", kind: "TAX_FEE", occurredOn: new Date("2026-01-02"), currency, amount: new Prisma.Decimal(5), fxBrl: new Prisma.Decimal(5), fee: new Prisma.Decimal(0) } as CashMovement;
  const [cost] = cashMovementLegs(row, 1);
  assert.equal(cost.amount, "-5"); assert.equal(cost.external, false); assert.equal(cost.expense, true);
  const deposit: CashLeg = {id:"deposit",day:"2026-01-01",currency,amount:"100",order:-1,external:true};
  const legs = [deposit,cost];
  assert.equal(replayCash(legs).balances.get(currency)?.toFixed(),"95");
  assert.throws(() => replayCash([{...deposit,amount:"4"},cost]), /Insufficient/);
  const observations = portfolioWithCash([{day:deposit.day,value:0,flow:100},{day:cost.day,value:0,flow:0}], legs, currency, () => 1);
  assert.equal(observations[1].outflow,0);
  assert.ok(Math.abs(timeWeightedReturns(observations).at(-1)!.percent! + 5) < 1e-10);
  const gains = cashGains(legs,cost.day,currency,() => 1)!;
  assert.equal(gains.realized,-5); assert.equal(gains.total,-5); assert.equal(gains.unrealized,0);
  assert.equal(cashHistoryTotals([{kind:"TAX_FEE",currency,amount:"-5"}],currency).withdrawals.toFixed(),"0");
  assert.equal(cashGains(legs,cost.day,currency,() => 2)?.realized,-10);
});

test("dated expense FX reconciles NAV, monetary gains and TWR across all nine currency pairs", () => {
  const rates = { "2026-01-01": {USD:5,EUR:6,BRL:1}, "2026-01-02": {USD:6,EUR:8,BRL:1} };
  for (const currency of ["USD","EUR","BRL"] as const) for (const target of ["USD","EUR","BRL"] as const) {
    const deposit: CashLeg = {id:"deposit",day:"2026-01-01",currency,amount:"100",order:-1,external:true};
    const expense: CashLeg = {id:"expense",day:"2026-01-02",currency,amount:"-5",order:1,external:false,expense:true};
    const fx = (from: typeof currency, to: typeof target, day: string) => {
      const point = rates[day as keyof typeof rates]; return point[from]/point[to];
    };
    const basis = 100 * fx(currency,target,deposit.day), value = 95 * fx(currency,target,expense.day);
    const gains = cashGains([deposit,expense],expense.day,target,fx)!;
    assert.ok(Math.abs(gains.total - (value-basis)) < 1e-8, `${currency}/${target} monetary result`);
    const points = portfolioWithCash([{day:deposit.day,value:0,flow:0},{day:expense.day,value:0,flow:0}], [deposit,expense],target,fx);
    assert.equal(points[1].outflow,0);
    assert.ok(Math.abs(timeWeightedReturns(points).at(-1)!.percent! - ((value/basis-1)*100)) < 1e-8, `${currency}/${target} TWR`);
  }
});
