import assert from "node:assert/strict";
import { test } from "node:test";
import { cashHistorySeries } from "@/modules/portfolio/domain/cash-history-series";
import type { CashLeg } from "@/modules/portfolio/domain/cash-ledger";
test("cash chart uses daily closing balances, keeps native currencies and never invents intraday spikes", () => {
  const legs: CashLeg[] = [{ id: "deposit", day: "2026-01-01", amount: "100", currency: "USD", order: -1, external: true }, { id: "buy", day: "2026-01-01", amount: "-100", currency: "USD", order: 0, external: false }, { id: "coupon", day: "2026-01-02", amount: "10", currency: "USD", order: 1, external: false }, { id: "eur", day: "2026-01-02", amount: "5", currency: "EUR", order: -1, external: true }];
  const before = structuredClone(legs);
  assert.deepEqual(cashHistorySeries(legs, "2026-01-03", "USD", currency => currency === "EUR" ? 2 : 1).map(row => row.value), [0,20,20]);
  assert.deepEqual(cashHistorySeries(legs, "2026-01-02", "BRL", () => null).map(row => row.value), [0,null]);
  assert.deepEqual(legs, before);
});
