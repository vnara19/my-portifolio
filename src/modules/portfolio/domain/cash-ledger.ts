import { Prisma } from "@/generated/prisma/browser";

export const CASH_CURRENCIES = ["USD", "EUR", "BRL"] as const;
export type CashCurrency = typeof CASH_CURRENCIES[number];
type Decimal = InstanceType<typeof Prisma.Decimal>;
const CashDecimal = Prisma.Decimal.clone({ precision: 64 });
export type CashLeg = {
  id: string;
  day: string;
  currency: CashCurrency;
  amount: string;
  /** Deposits precede trades; trades retain their explicitly recorded daily order. */
  order: number;
  external: boolean;
  /** Explicit portfolio cost, excluded from external funding. */
  expense?: boolean;
};
export class CashBalanceError extends Error {
  constructor(public readonly day: string, public readonly currency: CashCurrency, public readonly shortfall: string) {
    super(`Insufficient ${currency} cash on ${day.split("-").reverse().join("/")}. Add ${currency} ${shortfall} before completing this transaction.`);
    this.name = "CashBalanceError";
  }
}
const zero = () => new CashDecimal(0);
export function cashDecimal(value: string) {
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) throw new Error("Enter a valid cash amount.");
  const amount = new CashDecimal(value);
  if (!amount.isFinite() || amount.abs().gte("1e22") || amount.decimalPlaces() > 20) throw new Error("The cash amount exceeds the supported precision.");
  return amount;
}
function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) throw new Error("Enter a valid cash date.");
}
export function orderedCashLegs(legs: readonly CashLeg[]) {
  const ids = new Set<string>();
  for (const leg of legs) {
    validDay(leg.day);
    cashDecimal(leg.amount);
    if (!CASH_CURRENCIES.includes(leg.currency) || !Number.isSafeInteger(leg.order) || ids.has(leg.id)) throw new Error("Invalid or duplicate cash movement.");
    ids.add(leg.id);
  }
  return [...legs].sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order || a.id.localeCompare(b.id));
}
/** Validate every historical boundary, not just today's balance. Never net currencies. */
export function replayCash(legs: readonly CashLeg[], through?: string) {
  if (through) validDay(through);
  const balances = new Map<CashCurrency, Decimal>();
  const rows: (CashLeg & { balance: string })[] = [];
  for (const leg of orderedCashLegs(legs)) {
    if (through && leg.day > through) break;
    const balance = (balances.get(leg.currency) ?? zero()).plus(leg.amount);
    if (balance.lt(0)) throw new CashBalanceError(leg.day, leg.currency, balance.neg().toFixed());
    balances.set(leg.currency, balance);
    rows.push({ ...leg, balance: balance.toFixed() });
  }
  return { balances, rows };
}
/** Migration-only proposal. Each deposit covers the shortfall at its own purchase,
 * including fees already in the all-in debit. Sale proceeds are spent first.
 * This function never edits the investment ledger or manufactures withdrawals.
 */
export function planCashFunding(legs: readonly CashLeg[]) {
  const balances = new Map<CashCurrency, Decimal>();
  const deposits: CashLeg[] = [];
  for (const leg of orderedCashLegs(legs)) {
    let balance = balances.get(leg.currency) ?? zero();
    const next = balance.plus(leg.amount);
    if (next.lt(0)) {
      if (leg.external || cashDecimal(leg.amount).gte(0)) throw new Error("Only investment purchases can receive migration funding.");
      const amount = next.neg();
      deposits.push({ id: `funding:${leg.id}`, day: leg.day, currency: leg.currency, amount: amount.toFixed(), order: -1, external: true });
      balance = balance.plus(amount);
    }
    balances.set(leg.currency, balance.plus(leg.amount));
  }
  replayCash([...legs, ...deposits]);
  return { deposits, balances };
}

/** An executed exchange is two native legs, plus an explicitly denominated fee.
 * Reporting-currency preferences never create an exchange.
 */
export function exchangeCashLegs(input: { id: string; day: string; from: CashCurrency; paid: string; to: CashCurrency; received: string; feeCurrency?: CashCurrency; fee?: string; order: number }) {
  if (input.from === input.to || cashDecimal(input.paid).lte(0) || cashDecimal(input.received).lte(0)) throw new Error("Enter two different currencies and positive exchanged amounts.");
  const legs: CashLeg[] = [
    { id: `${input.id}:out`, day: input.day, currency: input.from, amount: cashDecimal(input.paid).neg().toFixed(), order: input.order, external: false },
    { id: `${input.id}:in`, day: input.day, currency: input.to, amount: input.received, order: input.order + 1, external: false },
  ];
  const fee = cashDecimal(input.fee ?? "0");
  if (fee.lt(0) || (fee.gt(0) && !input.feeCurrency)) throw new Error("Select the fee currency and enter a non-negative fee.");
  if (fee.gt(0)) legs.push({ id: `${input.id}:fee`, day: input.day, currency: input.feeCurrency!, amount: fee.neg().toFixed(), order: input.order + 2, external: false });
  orderedCashLegs(legs);
  return legs;
}
