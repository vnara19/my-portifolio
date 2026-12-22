import { changeCouponReceipt } from "./coupon-editing";
import { createHash } from "node:crypto";
import type { CashMovement } from "@/generated/prisma/client";
import { cashDecimal, replayCash, type CashCurrency } from "../domain/cash-ledger";
import { cashEnabled, cashRate, cashReferenceRates, readCashLedger, withCashLock } from "./cash";

export type EditableCashMovement = { id: string; revision: string; kind: "DEPOSIT" | "WITHDRAWAL" | "EXCHANGE" | "TAX_FEE" | "COUPON"; date: string; currency: CashCurrency; amount: string; toCurrency?: CashCurrency; toAmount?: string; feeCurrency?: CashCurrency; fee?: string; note?: string };
export function editableCashMovement(row: CashMovement): EditableCashMovement | null {
  if ((row.sourceTransactionId && row.kind !== "COUPON") || !["DEPOSIT", "WITHDRAWAL", "EXCHANGE", "TAX_FEE", "COUPON"].includes(row.kind)) return null;
  const revision = createHash("sha256").update(JSON.stringify(row)).digest("hex");
  return { id: row.id, revision, kind: row.kind as EditableCashMovement["kind"], date: row.occurredOn.toISOString().slice(0, 10), currency: row.currency as CashCurrency, amount: row.amount.toFixed(), note: row.note ?? "", ...(row.toCurrency ? { toCurrency: row.toCurrency as CashCurrency, toAmount: row.toAmount!.toFixed(), feeCurrency: (row.feeCurrency ?? row.currency) as CashCurrency, fee: row.fee.toFixed() } : {}) };
}
/** All corrections replay every dated native balance under the investment lock.
 * Linked receipts require correction of their investment/cost records together.
 */
export async function changeCashMovement(id: string, revision: string, edit: { date: string; amount: string; toAmount?: string; fee?: string; feeCurrency?: CashCurrency; note?: string } | null) {
  return withCashLock(async tx => {
    if (!await cashEnabled(tx)) throw new Error("Cash is not enabled for this portfolio.");
    const row = await tx.cashMovement.findFirst({ where: { id } });
    if (!row) throw new Error("This cash movement is no longer available.");
    const current = editableCashMovement(row);
    if (!current) throw new Error("Correct this confirmed receipt together with its original investment record.");
    if (current.revision !== revision) throw new Error("This cash movement changed. Refresh and try again.");
    if (row.kind === "COUPON") {
      if (edit && (!/^\d{4}-\d{2}-\d{2}$/.test(edit.date) || !Number.isFinite(Date.parse(edit.date)) || new Date(edit.date).toISOString().slice(0,10) !== edit.date || edit.date > new Date().toISOString().slice(0,10) || cashDecimal(edit.amount).lt(0) || (edit.note?.length ?? 0) > 128)) throw new Error("Review the amount and date.");
      await changeCouponReceipt(tx,row,edit);
      replayCash((await readCashLedger(tx)).legs);
      return;
    }
    if (!edit) await tx.cashMovement.delete({ where: { id } });
    else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(edit.date) || !Number.isFinite(Date.parse(edit.date)) || new Date(edit.date).toISOString().slice(0, 10) !== edit.date || edit.date > new Date().toISOString().slice(0, 10) || !cashDecimal(edit.amount).gt(0)) throw new Error("Review the amount and date.");
      if (row.kind === "EXCHANGE" && (!edit.toAmount || !cashDecimal(edit.toAmount).gt(0) || cashDecimal(edit.fee ?? "0").lt(0))) throw new Error("Review the exchange amounts and fee.");
      if (edit.note && edit.note.length > 128) throw new Error("Use at most 128 characters for the note.");
      const changedDate = current.date !== edit.date;
      await tx.cashMovement.update({ where: { id }, data: { occurredOn: new Date(edit.date), amount: edit.amount, ...(edit.note !== undefined ? { note: edit.note || null } : {}),
        ...(changedDate ? { fxBrl: await cashRate(tx, current.currency, edit.date), ...await cashReferenceRates(tx, edit.date), ...(row.toCurrency ? { toFxBrl: await cashRate(tx, row.toCurrency as CashCurrency, edit.date) } : {}) } : {}),
        ...(row.kind === "EXCHANGE" ? { toAmount: edit.toAmount, fee: edit.fee ?? "0", feeCurrency: edit.feeCurrency ?? current.feeCurrency } : {}) } });
    }
    replayCash((await readCashLedger(tx)).legs);
  });
}
