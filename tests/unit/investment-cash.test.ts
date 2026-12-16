import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@/generated/prisma/browser";
import { purchaseCost, purchaseNote } from "@/modules/portfolio/domain/purchase-cost";
import { investmentCashLeg, type InvestmentCashSource } from "@/modules/portfolio/domain/investment-cash";

const source = (changes: Partial<InvestmentCashSource> = {}): InvestmentCashSource => ({
  id: "source", kind: "CONTRIBUTION", occurredOn: new Date("2026-12-10"), createdAt: new Date("2026-12-10T12:00Z"),
  quantity: new Prisma.Decimal(100), unitPriceBrl: null, amountBrl: new Prisma.Decimal(100), note: null, transferId: null,
  position: { asset: { baseCurrency: "BRL", assetType: "fixed-income", cashAccount: false } }, ...changes,
});
test("fee-inclusive payments use the execution currency and precision, not BRL storage rounding", () => {
  for (const currency of ["USD", "EUR", "BRL"] as const) {
    const input = { price: "79000.12345678", commission: "1.35", currency, occurredOn: "2026-12-10" };
    const cost = purchaseCost("0.006594936709", input.price, input.commission, "5.12345678");
    const row = source({ quantity: cost.quantity, unitPriceBrl: cost.unitPriceBrl, amountBrl: cost.amountBrl, note: purchaseNote(input, cost.quantity.toFixed(), "5.12345678"), position: { asset: { baseCurrency: currency, assetType: "eu-market", cashAccount: false } } });
    assert.equal(investmentCashLeg(row, 0)?.amount, cost.nativeCost.neg().toFixed());
    assert.equal(investmentCashLeg(row, 0)?.currency, currency);
  }
});
test("Bitcoin's storage base BTC does not become a cash currency", () => {
  const cost = purchaseCost("0.01", "52000", "2.35", "5");
  const row = source({ ...cost, note: purchaseNote({ price: "52000", commission: "2.35", currency: "USD", occurredOn: "2026-12-10" }, "0.01", "5"), position: { asset: { baseCurrency: "BTC", assetType: "crypto", cashAccount: false } } });
  assert.equal(investmentCashLeg(row, 0)?.amount, "-522.35");
  assert.equal(investmentCashLeg(row, 0)?.currency, "USD");
});
test("sale commissions reduce the cash receipt exactly once", () => {
  const cost = purchaseCost("10", "20", "3", "6", "SELL");
  const row = source({ ...cost, kind: "WITHDRAWAL", note: purchaseNote({ price: "20", commission: "3", currency: "EUR", occurredOn: "2026-12-10", side: "SELL" }, "10", "6"), position: { asset: { baseCurrency: "EUR", assetType: "eu-market", cashAccount: false } } });
  assert.equal(investmentCashLeg(row, 0)?.amount, "197");
});
test("bond all-in acquisition includes interest and costs without a second debit", () => {
  const row = source({ amountBrl: new Prisma.Decimal("4961.55"), note: "Bond acquisition: USD 992.31 total paid including accrued interest and fees; FX 5 BRL/USD.", position: { asset: { baseCurrency: "USD", assetType: "international-bond", cashAccount: false } } });
  assert.equal(investmentCashLeg(row, 0)?.amount, "-992.31");
});
test("unknown foreign amounts and existing manual cash holdings require reconciliation", () => {
  assert.throws(() => investmentCashLeg(source({ position: { asset: { baseCurrency: "EUR", assetType: "eu-market", cashAccount: false } } }), 0), /unavailable/);
  assert.throws(() => investmentCashLeg(source({ position: { asset: { baseCurrency: "BRL", assetType: "brl-cash", cashAccount: true } } }), 0), /reconciliation/);
});
test("custody transfers, capitalized accrual and predicted income are never migration deposits", () => {
  assert.equal(investmentCashLeg(source({ transferId: "transfer" }), 0), null);
  assert.equal(investmentCashLeg(source({ kind: "INCOME" }), 0), null);
  assert.throws(() => investmentCashLeg(source({ kind: "OPENING" }), 0), /opening holding/);
});
