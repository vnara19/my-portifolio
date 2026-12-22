import { Prisma } from "@/generated/prisma/browser";
import { recordedTradeAmounts } from "./purchase-cost";
import type { PositionTransactionView } from "../application/get-position-history";
export type TradeCell = "date" | "quantity" | "price" | "commission" | "amount" | "note";
export function tradeUserNote(note: string | null) {
  const encoded = / User note \(encoded\): (\S+)/.exec(note ?? "");
  if(encoded){try{return decodeURIComponent(encoded[1]);}catch{return "";}}
  const match = / User note: ("(?:\\.|[^"\\])*")/.exec(note ?? "");
  if (!match) return "";
  try { return JSON.parse(match[1]) as string; } catch { return ""; }
}
/** Use recorded execution inputs, never a current quote or reporting-currency price. */
export function inlineTradeValues(entry: PositionTransactionView) {
  const match = /^(Purchase|Sale): ([\d.]+) × (USD|EUR|BRL) ([\d.]+); commission (USD|EUR|BRL) ([\d.]+); FX ([\d.]+) BRL\/(USD|EUR|BRL)\./.exec(entry.note ?? "");
  if (!match || match[3] !== match[5] || match[3] !== match[8]) return null;
  const checked=recordedTradeAmounts({...entry,quantity:new Prisma.Decimal(entry.quantity),unitPriceBrl:entry.unitPriceBrl===null?null:new Prisma.Decimal(entry.unitPriceBrl),amountBrl:new Prisma.Decimal(entry.amountBrl)});
  if(!checked)return null;
  const quantity = match[2], price = match[4], commission = match[6];
  const amountInvested = new RegExp(` Invested ${match[3]} (\\d+(?:\\.\\d+)?)\\.`).exec(entry.note ?? "")?.[1];
  const total = new Prisma.Decimal(amountInvested ?? new Prisma.Decimal(quantity).mul(price)).plus(new Prisma.Decimal(commission).mul(match[1] === "Sale" ? -1 : 1));
  return { quantity, price, commission, amountInvested, currency: match[3] as "USD" | "EUR" | "BRL", fxBrl: match[7], amount: total.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2), date: entry.occurredOn, note: tradeUserNote(entry.note) };
}
/** Editing a total preserves units and commission; reject totals not representable by supported price precision. */
export function executionPriceFromTotal(total: string, quantity: string, commission: string, sale: boolean) {
  const amount = new Prisma.Decimal(total), units = new Prisma.Decimal(quantity), fee = new Prisma.Decimal(commission);
  if (!amount.gt(0) || amount.decimalPlaces() > 2 || !units.gt(0) || fee.lt(0)) throw new Error("Review the execution price, quantity and commission.");
  const price = amount.plus(fee.mul(sale ? 1 : -1)).div(units).toDecimalPlaces(8, Prisma.Decimal.ROUND_HALF_UP);
  if (!price.gt(0) || !units.mul(price).plus(fee.mul(sale ? -1 : 1)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).eq(amount)) throw new Error("The invested amount does not match the quantity and purchase price, allowing for displayed-price rounding.");
  return price.toFixed();
}
