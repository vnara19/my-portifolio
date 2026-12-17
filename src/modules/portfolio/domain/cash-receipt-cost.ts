import { Prisma } from "@/generated/prisma/browser";
/** Recover confirmed native receipts before legacy BRL-cent storage rounding. */
export function recordedCashReceiptBrl(row: { kind: string; note: string | null; amountBrl: InstanceType<typeof Prisma.Decimal> }) {
  const match = /^(Bond coupon|Cash redemption|Dividend): (USD|EUR|BRL) (\d+(?:\.\d+)?); Confirmed receipt for \d{4}-\d{2}-\d{2}; FX (\d+(?:\.\d+)?) BRL\/(USD|EUR|BRL)\./.exec(row.note ?? "");
  if (!match || match[2] !== match[5] || row.kind !== (match[1] === "Cash redemption" ? "WITHDRAWAL" : "INCOME")) return null;
  const rate = new Prisma.Decimal(match[4]), amount = new Prisma.Decimal(match[3]).mul(rate);
  return rate.gt(0) && amount.toDecimalPlaces(2).eq(row.amountBrl) ? amount : null;
}
