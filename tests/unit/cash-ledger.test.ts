import assert from "node:assert/strict";
import { test } from "node:test";
import { CashBalanceError, exchangeCashLegs, planCashFunding, replayCash, type CashLeg } from "@/modules/portfolio/domain/cash-ledger";

const leg = (id: string, day: string, amount: string, currency: CashLeg["currency"] = "USD", external = false, order = 0): CashLeg => ({ id, day, amount, currency, external, order });
test("same-day funding precedes a fee-inclusive Bitcoin purchase irrespective of input order", () => {
  const buy = leg("buy", "2026-12-10", "-522.35");
  const deposit = leg("deposit", buy.day, "522.35", "USD", true, -1);
  assert.equal(replayCash([buy, deposit]).balances.get("USD")?.toFixed(), "0");
});
test("migration reuses the two sales and deposits only each native shortfall", () => {
  const inputs = [leg("buy1", "2026-01-01", "-100"), leg("sale1", "2026-02-01", "60"), leg("buy2", "2026-02-02", "-80"), leg("sale2", "2026-02-03", "10"), leg("eur", "2026-02-04", "-30", "EUR")];
  const before = structuredClone(inputs);
  const { deposits, balances } = planCashFunding(inputs);
  assert.deepEqual(deposits.map(d => d.amount), ["100", "20", "30"]);
  assert.equal(balances.get("USD")?.toFixed(), "10");
  assert.equal(balances.get("EUR")?.toFixed(), "0");
  assert.deepEqual(inputs, before);
});
test("a later deposit cannot fund a backdated purchase and foreign cash cannot fund it", () => {
  assert.throws(() => replayCash([leg("buy", "2026-01-01", "-10"), leg("deposit", "2026-01-02", "10", "USD", true, -1)]), CashBalanceError);
  assert.throws(() => replayCash([leg("eur", "2026-01-01", "100", "EUR", true, -1), leg("buy", "2026-01-01", "-10")]), /Insufficient USD/);
});
test("native balances appear only for used currencies, with exact decimal arithmetic", () => {
  const result = replayCash([leg("in", "2026-01-01", "0.3", "BRL", true, -1), leg("a", "2026-01-01", "-0.1", "BRL"), leg("b", "2026-01-02", "-0.2", "BRL")]);
  assert.equal(result.balances.size, 1);
  assert.equal(result.balances.get("BRL")?.toFixed(), "0");
});
test("exchange principal is internal, keeps actual received amount and charges the fee once", () => {
  const exchange = exchangeCashLegs({ id: "fx", day: "2026-01-02", from: "USD", paid: "100", to: "BRL", received: "500", feeCurrency: "BRL", fee: "2", order: 0 });
  const result = replayCash([leg("deposit", "2026-01-01", "100", "USD", true), ...exchange]);
  assert.equal(result.balances.get("USD")?.toFixed(), "0");
  assert.equal(result.balances.get("BRL")?.toFixed(), "498");
  assert.ok(exchange.every(row => !row.external));
});
test("historical deletion or edits cannot create an intermediate deficit even with a positive ending balance", () => {
  assert.throws(() => replayCash([leg("in", "2026-01-01", "5", "USD", true), leg("buy", "2026-01-02", "-6"), leg("later", "2026-01-03", "100", "USD", true)]), /02\/01\/2026/);
});
test("reject impossible dates, duplicate IDs and invalid amounts instead of silently coercing them", () => {
  assert.throws(() => replayCash([leg("bad", "2026-02-30", "1")]), /date/);
  assert.throws(() => replayCash([leg("same", "2026-01-01", "1"), leg("same", "2026-01-02", "2")]), /duplicate/);
  assert.throws(() => replayCash([leg("bad", "2026-01-01", "NaN")]), /amount/);
});
test("large native cash payments retain cents without changing global investment precision", () => {
  const result = replayCash([leg("deposit", "2026-01-01", "1000000000000000000000.01", "USD", true, -1), leg("buy", "2026-01-01", "-1000000000000000000000")]);
  assert.equal(result.balances.get("USD")?.toFixed(), "0.01");
});
test("historical coupons replace migration funding only when later purchases consume the receipts", () => {
  const trades = [leg("initial", "2026-01-01", "-100"), leg("small", "2026-03-01", "-10"), leg("later", "2026-04-01", "-30"), leg("eur", "2026-04-01", "-50", "EUR")];
  const unchanged = structuredClone(trades);
  const coupon = leg("coupon", "2026-02-01", "25");
  const plan = planCashFunding([...trades, coupon]);
  assert.deepEqual(plan.deposits.map(row => [row.id, row.amount]), [["funding:initial", "100"], ["funding:eur", "50"], ["funding:later", "15"]]);
  assert.ok([...replayCash([...trades, coupon, ...plan.deposits]).balances.values()].every(value => value.isZero()));
  assert.deepEqual(trades, unchanged);
  const unspent = planCashFunding([...trades, leg("late-coupon", "2026-05-01", "25")]);
  assert.equal(unspent.balances.get("USD")?.toFixed(), "25", "A receipt after the last purchase must remain cash, never an invented withdrawal.");
});
