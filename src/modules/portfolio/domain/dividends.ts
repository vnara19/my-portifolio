import {isCashIncome} from "./transaction-groups";
import { z } from "zod";
import { cashDecimal, CASH_CURRENCIES, type CashCurrency } from "./cash-ledger";
export const dividendInput = z.object({ assetId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(day => Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day && day <= new Date().toISOString().slice(0, 10), "Enter a valid payment date no later than today."), currency: z.enum(CASH_CURRENCIES), amount: z.string().max(48).refine(value => { try { return cashDecimal(value).gt(0); } catch { return false; } }, "Enter the positive net amount received."), note: z.string().trim().max(128).default(""), requestId: z.string().uuid() });
export type DividendInput = z.infer<typeof dividendInput>;
export type EditableDividend = DividendInput & { id: string; revision: string };
export type DividendAsset = { id: string; name: string; symbol: string; currency: CashCurrency; assetType: string | null; quoteSymbol: string | null };
export const nonDividendTypes = ["pension", "crypto", "treasury", "international-bond", "fixed-income", "savings", "brl-cash", "usd-balance", "eur-balance"];
export function dividendNote(currency: CashCurrency, amount: string, day: string, fx: string, note: string) {
  return `Dividend: ${currency} ${amount}; Confirmed receipt for ${day}; FX ${fx} BRL/${currency}.${note ? ` User note: ${JSON.stringify(note)}` : ""}`;
}
export function dividendUserNote(note: string | null) {
  const match = / User note: (".*")$/.exec(note ?? "");
  if (!match) return "";
  try { const value: unknown = JSON.parse(match[1]); return typeof value === "string" ? value : ""; } catch { return ""; }
}
export type DividendPayment = { kind: string; day: string; currency: CashCurrency; amount: string; fxBrl: string; usdRateBrl: string | null; eurRateBrl: string | null };
/** Income is valued once at receipt FX. Later cash FX belongs to cash P&L. */
export function dividendReceivedAmount(payment: DividendPayment, target: CashCurrency) {
  return payment.kind === "DIVIDEND" ? incomeReceivedAmount(payment,target) : cashDecimal("0");
}
/** Received dividends and coupons share the same dated payment-FX convention. */
export function incomeReceivedAmount(payment: DividendPayment, target: CashCurrency) {
  if (!isCashIncome(payment.kind)) return cashDecimal("0");
  if (payment.currency === target) return cashDecimal(payment.amount);
  const divisor = target === "BRL" ? "1" : target === "USD" ? payment.usdRateBrl : payment.eurRateBrl;
  if (!divisor || !cashDecimal(divisor).gt(0) || !cashDecimal(payment.fxBrl).gt(0)) return null;
  return cashDecimal(payment.amount).mul(payment.fxBrl).div(divisor);
}
export function dividendIncomeTotal(payments: DividendPayment[], on: string, target: CashCurrency): number | null {
  let sum = cashDecimal("0");
  for (const payment of payments) if (payment.kind === "DIVIDEND" && payment.day <= on) {
    const amount = dividendReceivedAmount(payment, target);
    if (amount === null) return null;
    sum = sum.plus(amount);
  }
  return sum.toNumber();
}

export function incomeReceivedTotal(payments:DividendPayment[],on:string,target:CashCurrency):number|null{
 let sum=cashDecimal("0");
 for(const payment of payments)if(isCashIncome(payment.kind)&&payment.day<=on){const amount=incomeReceivedAmount(payment,target);if(amount===null)return null;sum=sum.plus(amount);}
 return sum.toNumber();
}
