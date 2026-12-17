import { cashDecimal, replayCash, type CashCurrency, type CashLeg } from "./cash-ledger";
import type { CashFx } from "./cash-reporting";
export type CashHistoryPoint = { day: string; value: number | null };
/** One replay, daily closing native balances and dated reporting FX. No intraday interpolation. */
export function cashHistorySeries(legs: CashLeg[], through: string, currency: CashCurrency, fx: CashFx): CashHistoryPoint[] {
  const rows = replayCash(legs, through).rows;
  if (!rows.length) return [];
  const balances = new Map<CashCurrency, string>();
  const points: CashHistoryPoint[] = [];
  let cursor = 0;
  for (let time = Date.parse(rows[0].day); time <= Date.parse(through); time += 86400000) {
    const day = new Date(time).toISOString().slice(0, 10);
    while (cursor < rows.length && rows[cursor].day <= day) { const row = rows[cursor++]; balances.set(row.currency, row.balance); }
    let value = cashDecimal("0"), missing = false;
    for (const [native, units] of balances) {
      if (cashDecimal(units).isZero()) continue;
      const rate = fx(native, currency, day);
      if (rate === null || !Number.isFinite(rate) || rate <= 0) { missing = true; break; }
      value = value.plus(cashDecimal(units).mul(rate));
    }
    points.push({ day, value: missing ? null : value.toNumber() });
  }
  return points;
}
