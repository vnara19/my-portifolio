import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "@/generated/prisma/browser";
import { recordedCashReceiptBrl } from "@/modules/portfolio/domain/cash-receipt-cost";
test("confirmed net receipts retain native precision through BRL-cent storage", () => {
  const amount = new Prisma.Decimal("1.23456789").mul("5.12345678");
  const row = { kind: "INCOME", amountBrl: amount.toDecimalPlaces(2), note: "Bond coupon: USD 1.23456789; Confirmed receipt for 2026-12-10; FX 5.12345678 BRL/USD." };
  assert.equal(recordedCashReceiptBrl(row)?.toFixed(), amount.toFixed());
  assert.equal(recordedCashReceiptBrl({ ...row, amountBrl: new Prisma.Decimal(100) }), null);
  assert.equal(recordedCashReceiptBrl({ ...row, kind: "CONTRIBUTION" }), null);
});
