import { Prisma } from "@/generated/prisma/browser";
import { cashDecimal, orderedCashLegs, replayCash, type CashCurrency, type CashLeg } from "./cash-ledger";
import type { TwrObservation } from "./time-weighted-return";

export type CashFx = (currency: CashCurrency, target: CashCurrency, day: string, operation?: CashLeg) => number | null;
/** Monthly/manual valuation references must match the surrounding portfolio
 * snapshot. Historical payment FX still comes from the operation's own capture.
 */
export function cashValuationFx(rates: { USD: number | null; EUR: number | null }, fallback: CashFx, on: string): CashFx {
  return (currency, target, day, operation) => {
    if (operation || day !== on) return fallback(currency, target, day, operation);
    if (currency === target) return 1;
    const from = currency === "BRL" ? 1 : rates[currency];
    const to = target === "BRL" ? 1 : rates[target];
    return from !== null && to !== null && from > 0 && to > 0 ? from / to : fallback(currency, target, day);
  };
}
export function cashValue(legs: CashLeg[], on: string, target: CashCurrency, fx: CashFx): number | null {
  let value = cashDecimal("0");
  for (const [currency, balance] of replayCash(legs, on).balances) {
    if (balance.isZero()) continue;
    const rate = fx(currency, target, on);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) return null;
    value = value.plus(balance.mul(rate));
  }
  return value.toNumber();
}
/** Cash is part of portfolio NAV. Trades are internal; only actual deposits and
 * withdrawals are external. Individual-security observations are unchanged.
 */
export function portfolioWithCash(observations: TwrObservation[], legs: CashLeg[], target: CashCurrency, fx: CashFx, nonCashFunding: CashLeg[] = []): TwrObservation[] {
  let previous: number | null = 0;
  const rows = replayCash(legs).rows;
  const balances = new Map<CashCurrency, string>();
  let cursor = 0, fundingCursor=0;
  const funding=orderedCashLegs(nonCashFunding);
  return observations.map(point => {
    let inflow: number | null = 0, outflow: number | null = 0;
    while (cursor < rows.length && rows[cursor].day <= point.day) {
      const leg = rows[cursor++];
      balances.set(leg.currency, leg.balance);
      if (!leg.external) continue;
      const rate = leg.day === point.day ? fx(leg.currency, target, leg.day, leg) : null;
      if (rate === null || !Number.isFinite(rate) || rate <= 0) { inflow = null; outflow = null; continue; }
      const amount = new Prisma.Decimal(leg.amount).mul(rate).toNumber();
      if (inflow !== null && outflow !== null) { if (amount > 0) inflow += amount; else outflow -= amount; }
    }
    while(fundingCursor<funding.length&&funding[fundingCursor].day<=point.day){
      const leg=funding[fundingCursor++],rate=leg.day===point.day?fx(leg.currency,target,leg.day,leg):null;
      if(rate===null||!Number.isFinite(rate)||rate<=0){inflow=null;outflow=null;continue;}
      const amount=new Prisma.Decimal(leg.amount).mul(rate).toNumber();
      if(inflow!==null&&outflow!==null){if(amount>0)inflow+=amount;else outflow-=amount;}
    }
    let cash: number | null = 0;
    for (const [currency, balance] of balances) {
      if (new Prisma.Decimal(balance).isZero()) continue;
      const rate = fx(currency, target, point.day);
      if (rate === null || !Number.isFinite(rate) || rate <= 0) { cash = null; break; }
      cash += new Prisma.Decimal(balance).mul(rate).toNumber();
    }
    const value = cash === null || point.value === null ? null : point.value + cash;
    const gain: number | null = value === null || previous === null || inflow === null || outflow === null ? null : value - previous - inflow + outflow;
    const denominator: number | null = previous === null || inflow === null ? null : previous + inflow;
    previous = value;
    return { ...point, value, inflow, outflow, flow: inflow === null || outflow === null ? null : inflow - outflow,
      dailyGainUsd: gain, dailyGainPercent: gain === null || denominator === null || denominator <= 0 ? null : gain / denominator * 100 };
  });
}
/** Cash FX attribution uses average cost, so converting/spending cash releases
 * its historical basis. Explicit FX fees are expenses, never another contribution.
 */
export function cashGains(legs: CashLeg[], on: string, target: CashCurrency, fx: CashFx, onRealized?: (day: string, value: number) => void) {
  const states = new Map<CashCurrency, { units: InstanceType<typeof Prisma.Decimal>; cost: InstanceType<typeof Prisma.Decimal> }>();
  let realized = cashDecimal("0");
  for (const leg of orderedCashLegs(legs).filter(row => row.day <= on)) {
    const rate = fx(leg.currency, target, leg.day, leg);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) return null;
    const amount = cashDecimal(leg.amount), state = states.get(leg.currency) ?? { units: cashDecimal("0"), cost: cashDecimal("0") };
    // Executed FX may differ from the reference fixing. Recognize the actual
    // principal spread once; receiving the new currency at market basis alone
    // would otherwise hide that expense from monetary P&L.
    if (leg.id.startsWith("cash:") && /:(out|in)$/.test(leg.id)) realized = realized.plus(amount.mul(rate));
    if (amount.gte(0)) { state.units = state.units.plus(amount); state.cost = state.cost.plus(amount.mul(rate)); }
    else {
      const spent = amount.neg();
      if (spent.gt(state.units) || state.units.lte(0)) return null;
      const released = state.cost.mul(spent).div(state.units);
      realized = realized.plus(spent.mul(rate).minus(released));
      if (leg.expense || leg.id.endsWith(":fee")) realized = realized.minus(spent.mul(rate));
      state.units = state.units.minus(spent); state.cost = state.cost.minus(released);
    }
    states.set(leg.currency, state);
    onRealized?.(leg.day, realized.toNumber());
  }
  const value = cashValue(legs, on, target, fx);
  if (value === null) return null;
  const cost = [...states.values()].reduce((sum, state) => sum.plus(state.cost), cashDecimal("0"));
  const unrealized = cashDecimal(String(value)).minus(cost);
  return { realized: realized.toNumber(), unrealized: unrealized.toNumber(), total: realized.plus(unrealized).toNumber(), remainingCost: cost.toNumber() };
}

/** Combine cumulative investment realization with cash FX realization on its event date. */
export function realizedHistoryWithCash(history: { day: string; value: number }[], legs: CashLeg[], on: string, target: CashCurrency, fx: CashFx) {
  const cashByDay = new Map<string, number>();
  if (!cashGains(legs, on, target, fx, (day, value) => cashByDay.set(day, value))) return [];
  const days = [...new Set([...history.map(row => row.day), ...cashByDay.keys()])].filter(day => day <= on).sort();
  const investments = [...history].sort((a, b) => a.day.localeCompare(b.day));
  let cursor = 0, investment = 0, cash = 0;
  return days.map(day => {
    while (cursor < investments.length && investments[cursor].day <= day) investment = investments[cursor++].value;
    cash = cashByDay.get(day) ?? cash;
    return { day, value: investment + cash };
  });
}
