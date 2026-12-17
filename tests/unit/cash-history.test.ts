import { test } from "node:test";
import assert from "node:assert/strict";
import { cashHistoryTotals } from "../../src/modules/portfolio/domain/cash-history";
import { CashBalanceError } from "../../src/modules/portfolio/domain/cash-ledger";
test("cash history totals retain exact native funding and sum multiple withdrawals", () => {
  const rows = [
    { currency: "USD" as const, kind: "DEPOSIT", amount: "1000.12" },
    { currency: "USD" as const, kind: "WITHDRAWAL", amount: "-10.01" },
    { currency: "USD" as const, kind: "WITHDRAWAL", amount: "-20.02" },
    { currency: "USD" as const, kind: "EXCHANGE", amount: "-200" },
    { currency: "USD" as const, kind: "COUPON", amount: "5" },
    { currency: "BRL" as const, kind: "DEPOSIT", amount: "5000" },
  ];
  const usd = cashHistoryTotals(rows, "USD"), brl = cashHistoryTotals(rows, "BRL");
  assert.equal(usd.deposits.toFixed(), "1000.12"); assert.equal(usd.withdrawals.toFixed(), "30.03");
  assert.equal(brl.deposits.toFixed(), "5000"); assert.equal(brl.withdrawals.toFixed(), "0");
});
test("cash validation displays day/month/year while retaining its ISO protocol date", () => {
  const error = new CashBalanceError("2026-12-17", "USD", "6400");
  assert.match(error.message, /17\/12\/2026/); assert.equal(error.day, "2026-12-17");
});
