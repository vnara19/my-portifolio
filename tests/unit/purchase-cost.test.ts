import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { purchaseCost, purchaseNote, recordedBondAcquisition, recordedTradeAmounts } from "@/modules/portfolio/domain/purchase-cost";
import { Prisma } from "@/generated/prisma/client";
import { portfolioGains } from "@/modules/portfolio/domain/portfolio-gains";
import { preparePurchase } from "@/modules/portfolio/application/prepare-purchase";
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("validated native fills retain precision before BRL ledger rounding", () => {
  const input={price:"40.200151",commission:"3",currency:"EUR" as const,occurredOn:"2026-09-28"};
  const cost=purchaseCost("15.7959",input.price,input.commission,"5.9563");
  const stored={kind:"CONTRIBUTION",quantity:cost.quantity,unitPriceBrl:cost.unitPriceBrl,amountBrl:cost.amountBrl,note:purchaseNote(input,"15.7959","5.9563")};
  const exact=recordedTradeAmounts(stored)!;
  assert.ok(exact);
  assert.equal(exact.amountBrl.div("5.9563").toString(),cost.nativeCost.toString());
  assert.equal(exact.feeBrl.div("5.9563").toString(),"3");
  assert.equal(recordedTradeAmounts({...stored,amountBrl:stored.amountBrl.plus(1)}),null);
  assert.equal(recordedTradeAmounts({...stored,quantity:new Prisma.Decimal(1)}),null);
  assert.equal(recordedTradeAmounts({...stored,note:null}),null);
});

test("10.60 units retain fractional precision and EUR commission reduces USD unrealized gain", () => {
  const cost = purchaseCost("10.60", "100", "3", 6);
  assert.equal(cost.quantity.toString(), "10.6");
  assert.equal(purchaseCost("0.000000000001", "100", "0", 6).quantity.toFixed(), "0.000000000001");
  assert.equal(cost.nativeCost.toString(), "1063");
  assert.equal(cost.amountBrl.toString(), "6378");
  const gains = portfolioGains([{ holding: "fund", kind: "CONTRIBUTION", quantity: 10.6, amountBrl: cost.amountBrl.toNumber(), usdRate: 5, transferId: null }], [{ holding: "fund", quantity: 10.6, valueUsd: 1060 * 6 / 5 }]);
  assert.equal(gains.unrealizedUsd, -3.6);
  assert.equal(gains.realizedUsd, 0);
  assert.equal(gains.totalUsd, -3.6);
  assert.ok(Math.abs(gains.unrealizedPercent! - (-3 / 1063 * 100)) < 1e-8);
});
test("a partial sale carries acquisition commission through average cost", () => {
  const cost = purchaseCost("10", "100", "3", 6);
  const gains = portfolioGains([
    { holding: "fund", kind: "CONTRIBUTION", quantity: 10, amountBrl: cost.amountBrl.toNumber(), usdRate: 5, transferId: null },
    { holding: "fund", kind: "WITHDRAWAL", quantity: 5, amountBrl: 3300, usdRate: 5, transferId: null },
  ], [{ holding: "fund", quantity: 5, valueUsd: 660 }]);
  assert.equal(gains.unrealizedUsd, 58.2);
  assert.equal(gains.realizedUsd, 58.2);
});
test("invalid prices, fees and quantities cannot create acquisition cost", () => {
  for (const [quantity, price, fee] of [["0", "100", "3"], ["1", "-100", "3"], ["1", "100", "-3"], ["1", "100", "NaN"], ["0.0000000000001", "100", "0"]]) {
    assert.throws(() => purchaseCost(quantity, price, fee, 6));
  }
});
test("historical purchases use acquisition-date FX, not the current market quote", async () => {
  const seen: string[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    seen.push(url.searchParams.get("date")!);
    return Response.json({ date: "2026-10-09", base: url.pathname.includes("/EUR/") ? "EUR" : "USD", quote: "BRL", rate: url.pathname.includes("/EUR/") ? 6 : 5 });
  };
  const result = await preparePurchase({ price: "100", commission: "3", currency: "EUR", occurredOn: "2026-10-10" }, "10", "EUR", "2026-10-16");
  assert.deepEqual(seen, ["2026-10-10", "2026-10-10"]);
  assert.equal(result.cost.amountBrl.toNumber(), 6018);
  assert.match(result.note, /commission EUR 3/);
  await assert.rejects(preparePurchase({ price: "100", commission: "3", currency: "USD", occurredOn: "2026-10-10" }, "10", "EUR", "2026-10-16"), /currency/);
  await assert.rejects(preparePurchase({ price: "100", commission: "3", currency: "EUR", occurredOn: "2026-10-17" }, "10", "EUR", "2026-10-16"), /date/);
});

for (const [market, currency, fx] of [["US", "USD", 5], ["Brazil", "BRL", 1], ["Europe", "EUR", 6], ["Crypto", "USD", 5]] as const) {
  test(`${market} (${currency}): sale commission reduces realized profit and fractional partial sales retain average basis`, () => {
    const bought = purchaseCost("10.60", "100", "3", fx);
    const sold = purchaseCost("5.30", "120", "3", fx, "SELL");
    assert.equal(sold.nativeCost.toString(), "633");
    const gains = portfolioGains([
      { holding: market, kind: "CONTRIBUTION", quantity: 10.6, amountBrl: bought.amountBrl.toNumber(), usdRate: 5, transferId: null },
      { holding: market, kind: "WITHDRAWAL", quantity: 5.3, amountBrl: sold.amountBrl.toNumber(), usdRate: 5, transferId: null },
    ], [{ holding: market, quantity: 5.3, valueUsd: 636 * fx / 5 }]);
    assert.equal(gains.realizedUsd, 101.5 * fx / 5);
    assert.equal(gains.unrealizedUsd, 104.5 * fx / 5);
    const all = portfolioGains([
      { holding: market, kind: "CONTRIBUTION", quantity: 10.6, amountBrl: bought.amountBrl.toNumber(), usdRate: 5, transferId: null },
      { holding: market, kind: "WITHDRAWAL", quantity: 10.6, amountBrl: purchaseCost("10.6", "90", "3", fx, "SELL").amountBrl.toNumber(), usdRate: 5, transferId: null },
    ], []);
    assert.equal(all.unrealizedUsd, 0);
    assert.equal(all.realizedUsd, -112 * fx / 5);
  });
}
test("sale proceeds must exceed commission and execution amounts retain exact precision", () => {
  assert.throws(() => purchaseCost("1", "3", "3", 1, "SELL"), /Commission/);
  assert.throws(() => purchaseCost("1", "3", "4", 1, "SELL"), /Commission/);
  assert.equal(purchaseCost("0.00000001", "100000", "0", 5, "SELL").quantity.toString(), "1e-8");
});


test("Treasury statement principal preserves rounded unit-price differences and purchase costs", () => {
  const cost = purchaseCost("59.05", "170.56", "3", 1, "BUY", "10071.56");
  assert.equal(cost.amountBrl.toFixed(2), "10074.56");
  assert.equal(cost.unitPriceBrl.toString(), "170.56");
  assert.throws(() => purchaseCost("59.05", "170.56", "0", 1, "BUY", "9000"), /does not match/);
  assert.throws(() => purchaseCost("59.05", "170.56", "0", 1, "SELL", "10071.56"), /does not match/);
});


test("USD bond basis and external cash flow preserve the executed all-in payment", () => {
  const stored = {
    kind: "CONTRIBUTION",
    quantity: new Prisma.Decimal(10000),
    unitPriceBrl: null,
    amountBrl: new Prisma.Decimal("55260.12"),
    note: "Bond acquisition: USD 9951.40 total paid including accrued interest and fees; FX 5.553 BRL/USD.",
  };
  const acquisition = recordedBondAcquisition(stored);
  assert.ok(acquisition);
  assert.equal(acquisition.amountBrl.div("5.553").toString(), "9951.4");
  assert.equal(acquisition.price.toString(), "0.99514");
  assert.equal(recordedBondAcquisition({ ...stored, amountBrl: stored.amountBrl.plus("0.01") }), null);
});


test("new cash settlements round the all-in amount once and preserve exact units and legacy notes", () => {
  for (const currency of ["USD", "EUR", "BRL"] as const) {
    const input = { price: "45535.79", commission: "1.154", currency, occurredOn: "2026-12-22" };
    const rounded = purchaseCost("0.00220442", input.price, input.commission, "5.9563", "BUY", undefined, true);
    assert.equal(rounded.nativeCost.toFixed(2), "101.53");
    assert.equal(rounded.quantity.toFixed(), "0.00220442");
    const restored = recordedTradeAmounts({ kind: "CONTRIBUTION", quantity: rounded.quantity, unitPriceBrl: rounded.unitPriceBrl, amountBrl: rounded.amountBrl, note: purchaseNote(input, "0.00220442", "5.9563", true) });
    assert.equal(restored?.nativeAmount.toFixed(2), "101.53");
    const legacy = purchaseCost("0.00220442", input.price, input.commission, "5.9563");
    const old = recordedTradeAmounts({ kind: "CONTRIBUTION", quantity: legacy.quantity, unitPriceBrl: legacy.unitPriceBrl, amountBrl: legacy.amountBrl, note: purchaseNote(input, "0.00220442", "5.9563") });
    assert.equal(old?.nativeAmount.toFixed(), "101.5340061918");
  }
  assert.equal(purchaseCost("1", "1.005", "0", 1, "BUY", undefined, true).nativeCost.toFixed(2), "1.01");
  assert.equal(purchaseCost("1", "1.005", "0", 1, "SELL", undefined, true).nativeCost.toFixed(2), "1.01");
});
