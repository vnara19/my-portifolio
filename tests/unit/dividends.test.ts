import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/browser";
import { dividendInput, dividendIncomeTotal, dividendNote, dividendUserNote, type DividendPayment } from "@/modules/portfolio/domain/dividends";
import { recordedCashReceiptBrl } from "@/modules/portfolio/domain/cash-receipt-cost";
import { portfolioWithCash } from "@/modules/portfolio/domain/cash-reporting";
import { timeWeightedReturns } from "@/modules/portfolio/domain/time-weighted-return";
const payment: DividendPayment = { kind: "DIVIDEND", day: "2026-01-02", currency: "EUR", amount: "10", fxBrl: "8", usdRateBrl: "4", eurRateBrl: "8" };
test("dividends require a positive net amount, actual date and supported currency", () => {
  const input = { assetId: randomUUID(), requestId: randomUUID(), date: "2026-01-02", currency: "EUR", amount: "10" };
  assert.equal(dividendInput.parse(input).note, "");
  for (const patch of [{ amount: "0" }, { amount: "-1" }, { amount: "NaN" }, { date: "2026-02-30" }, { date: "2099-01-01" }, { currency: "CHF" }]) assert.equal(dividendInput.safeParse({ ...input, ...patch }).success, false);
});
test("dividend totals preserve payment FX in all reporting currencies, cutoff and missing data", () => {
  assert.equal(dividendIncomeTotal([payment], "2026-01-03", "USD"), 20);
  assert.equal(dividendIncomeTotal([payment], "2026-01-03", "BRL"), 80);
  assert.equal(dividendIncomeTotal([payment], "2026-01-03", "EUR"), 10);
  assert.equal(dividendIncomeTotal([payment], "2026-01-01", "USD"), 0);
  assert.equal(dividendIncomeTotal([{ ...payment, kind: "COUPON" }], "2026-01-03", "USD"), 0);
  assert.equal(dividendIncomeTotal([{ ...payment, usdRateBrl: null }], "2026-01-03", "USD"), null);
  assert.equal(dividendIncomeTotal([{ ...payment, usdRateBrl: null }], "2026-01-03", "EUR"), 10);
});
test("native dividend precision and escaped user notes survive legacy BRL-cent storage", () => {
  const amount = "1.234567890123456789", fx = "5.12345678", note = 'Received "net". FX 999 BRL/USD.\nUser note: x';
  const stored = dividendNote("USD", amount, "2026-01-02", fx, note);
  assert.equal(dividendUserNote(stored), note);
  const exact = new Prisma.Decimal(amount).mul(fx);
  assert.equal(recordedCashReceiptBrl({ kind: "INCOME", amountBrl: exact.toDecimalPlaces(2), note: stored })?.toFixed(), exact.toFixed());
});
test("a dividend credited to cash is internal income, counted once in TWR", () => {
  const legs = [{ id: "deposit", day: "2026-01-01", amount: "100", currency: "USD" as const, external: true, order: -1 }, { id: "buy", day: "2026-01-01", amount: "-100", currency: "USD" as const, external: false, order: 0 }, { id: "dividend", day: "2026-01-02", amount: "5", currency: "USD" as const, external: false, order: 0 }];
  const result = portfolioWithCash([{ day: "2026-01-01", value: 100, flow: 100 }, { day: "2026-01-02", value: 95, flow: -5 }], legs, "USD", (from, to) => from === to ? 1 : null);
  assert.equal(result[1].value, 100); assert.equal(result[1].flow, 0);
  assert.equal(timeWeightedReturns(result).at(-1)?.percent, 0, "An ex-dividend price drop offset by cash does not invent a loss or gain.");
});

test('income tab includes coupons at payment FX without changing dividend-only totals',async()=>{
 const {incomeReceivedTotal}=await import('@/modules/portfolio/domain/dividends');
 const {isCashIncome}=await import('@/modules/portfolio/domain/transaction-groups');
 const coupon={...payment,kind:'COUPON',amount:'5'};
 const receipts=[payment,coupon,{...payment,kind:'DEPOSIT',amount:'1000'},{...coupon,day:'2026-02-01'}];
 assert.equal(incomeReceivedTotal(receipts,'2026-01-03','USD'),30);
 assert.equal(incomeReceivedTotal(receipts,'2026-01-03','EUR'),15);
 assert.equal(incomeReceivedTotal(receipts,'2026-01-03','BRL'),120);
 assert.equal(dividendIncomeTotal(receipts,'2026-01-03','USD'),20);
 assert.equal(incomeReceivedTotal([{...coupon,usdRateBrl:null}],'2026-01-03','USD'),null);
 assert.deepEqual(['DIVIDEND','COUPON','DEPOSIT','WITHDRAWAL','EXCHANGE','TAX_FEE','REDEMPTION'].map(isCashIncome),[true,true,false,false,false,false,false]);
 assert.equal(coupon.kind,'COUPON','Presentation grouping never rewrites the ledger kind.');
});
