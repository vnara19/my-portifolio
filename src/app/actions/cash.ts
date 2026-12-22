"use server";
import { getCashNotifications } from "@/modules/portfolio/application/get-cash-notifications";
import { requireEnabledCurrencies } from "@/modules/portfolio/application/currency-settings";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { getUserDb, SCOPED_USER } from "@/lib/user-db";
import { CASH_CURRENCIES, cashDecimal, replayCash } from "@/modules/portfolio/domain/cash-ledger";
import { getCashState, cashEnabled, cashSchemaAvailable, createCashBook, cashRate, cashReferenceRates, readCashLedger, withCashLock } from "@/modules/portfolio/application/cash";
import { confirmCashReceipt, pendingCashReceipts } from "@/modules/portfolio/application/cash-receipts";
import { ensureDatedMonth } from "@/modules/portfolio/application/month-rollover";
import { fetchReferenceFxLatest } from "@/modules/quotes/infrastructure/frankfurter";
import type { EditActionResult } from "./edit-month";
import { changeCashMovement } from "@/modules/portfolio/application/cash-editing";
import { removeDividend, saveDividend } from "@/modules/portfolio/application/dividends";
import { dividendInput } from "@/modules/portfolio/domain/dividends";

const on = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10), "Enter a valid date no later than today.");
const currency = z.enum(CASH_CURRENCIES);
const amount = z.string().max(48).refine(value => { try { return cashDecimal(value).gte(0); } catch { return false; } }, "Enter a non-negative amount.");
const movement = z.object({ kind: z.enum(["DEPOSIT", "WITHDRAWAL", "EXCHANGE", "TAX_FEE"]), date: on, currency, amount, toCurrency: currency.optional(), toAmount: amount.optional(), feeCurrency: currency.optional(), fee: amount.optional(), requestId: z.string().uuid(), note: z.string().trim().max(128).optional() });
async function prepareRates(date: string, codes: string[]) {
  const db = (await getUserDb())!;
  for (const code of new Set(["USD", "EUR", ...codes].filter(code => code === "USD" || code === "EUR"))) {
    const known = await db.dailyQuote.findFirst({ where: { symbol: code, quoteDate: { lte: new Date(date), gte: new Date(Date.parse(date) - 7 * 86400000) } }, select: { id: true } });
    if (known) continue;
    const point = await fetchReferenceFxLatest(code as "USD" | "EUR", date);
    await db.dailyQuote.createMany({ data: [{ symbol: code, quoteDate: new Date(point.day), instrumentType: "FIAT", baseCurrency: code, valueBrl: point.value, provider: "frankfurter-ecb", fetchedAt: new Date() }], skipDuplicates: true });
  }
}
function refreshCash() {
  revalidatePath("/"); revalidatePath("/posicoes"); revalidatePath("/analysis"); revalidatePath("/posicoes/[accountId]/[assetId]", "page");
}
export async function saveCashMovementAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const parsed = movement.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Review the cash amount, currency and date." };
  try {
    const db = await getUserDb();
    if (!db || !await cashSchemaAvailable(db)) return { ok: false, message: "Cash is temporarily unavailable. Please try again later." };
    const data = parsed.data;
    if (!cashDecimal(data.amount).gt(0)) throw new Error("Enter a positive amount.");
    await prepareRates(data.date, [data.currency, data.toCurrency ?? "", data.feeCurrency ?? ""]);
    await ensureDatedMonth(data.date);
    await withCashLock(async tx => {
      await requireEnabledCurrencies(tx, [data.currency, ...(data.kind === "EXCHANGE" ? [data.toCurrency ?? "", data.feeCurrency ?? ""] : [])]);
      if (!await cashEnabled(tx)) {
        if (await tx.positionTransaction.findFirst({ select: { id: true } })) throw new Error("The existing investment history must be reconciled before enabling cash.");
        await createCashBook(tx);
      }
      const sourceKey = `manual:${data.requestId}`;
      if (await tx.cashMovement.findFirst({ where: { sourceKey } })) return;
      if (data.kind === "EXCHANGE" && (!data.toCurrency || !data.toAmount || data.currency === data.toCurrency || !cashDecimal(data.toAmount).gt(0))) throw new Error("Choose another currency and enter the amount received.");
      await tx.cashMovement.create({ data: { userId: SCOPED_USER, sourceKey, note: data.note || null, kind: data.kind, occurredOn: new Date(data.date), currency: data.currency, amount: data.amount, fxBrl: await cashRate(tx, data.currency, data.date), ...await cashReferenceRates(tx, data.date), toCurrency: data.toCurrency, toAmount: data.toAmount, toFxBrl: data.toCurrency ? await cashRate(tx, data.toCurrency, data.date) : null, feeCurrency: data.feeCurrency, fee: data.fee ?? "0" } });
      replayCash((await readCashLedger(tx)).legs);
    });
    refreshCash();
    return { ok: true, message: "Cash movement recorded." };
  } catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "Cash could not be recorded." }; }
}
export async function confirmCashReceiptAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const parsed = z.object({ key: z.string().max(240), date: on, amount, currency: currency.optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Review the received amount and date." };
  try {
    const db = (await getUserDb())!, data = parsed.data;
    if (await db.cashMovement.findFirst({ where: { sourceKey: data.key } })) return { ok: true, message: "This receipt has already been confirmed." };
    const candidates = data.key.startsWith("COUPON:") || data.key.startsWith("REDEMPTION:")
      ? await pendingCashReceipts(db, new Date().toISOString().slice(0, 10))
      : await getCashNotifications();
    const pending = candidates.find(row => row.key === data.key);
    if (!pending) throw new Error("This pending receipt is no longer available.");
    const receivedCurrency = pending.kind === "DIVIDEND" ? currency.parse(data.currency ?? pending.currency) : pending.currency;
    await prepareRates(data.date, [receivedCurrency]);
    const month = await ensureDatedMonth(data.date);
    if (pending.kind === "DIVIDEND") {
      await saveDividend(month.id, { assetId: pending.assetId, date: data.date, currency: receivedCurrency, amount: data.amount, requestId: pending.requestId, note: "" }, undefined, pending.scheduledOn);
      return { ok: true, message: "Dividend confirmed. Cash is now available." };
    }
    const result = await confirmCashReceipt(month.id, data);
    // The dialog closes on this response, then refreshes the dynamic pages separately.
    return { ok: true, message: "Receipt confirmed. Cash is now available.", undoToken: result.undoToken };
  } catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "The receipt could not be confirmed." }; }
}

export async function editCashMovementAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const checked = z.object({ id: z.string().uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/), date: on, amount, toAmount: amount.optional(), fee: amount.optional(), feeCurrency: currency.optional(), note: z.string().trim().max(128).optional() }).safeParse(input);
  if (!checked.success) return { ok: false, message: "Review the cash amount and date." };
  try {
    const db = (await getUserDb())!;
    const existing = await db.cashMovement.findFirst({ where: { id: checked.data.id } });
    if (!existing) throw new Error("This cash movement is no longer available.");
    if (existing.occurredOn.toISOString().slice(0, 10) !== checked.data.date) await prepareRates(checked.data.date, [existing.currency, existing.toCurrency ?? "", checked.data.feeCurrency ?? ""]);
    await ensureDatedMonth(checked.data.date);
    await changeCashMovement(checked.data.id, checked.data.revision, checked.data);
    refreshCash(); return { ok: true, message: "Cash movement updated." };
  } catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "Cash could not be updated." }; }
}
export async function deleteCashMovementAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const checked = z.object({ id: z.string().uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(input);
  if (!checked.success) return { ok: false, message: "Choose a valid cash movement." };
  try {
    await changeCashMovement(checked.data.id, checked.data.revision, null);
    refreshCash(); return { ok: true, message: "Cash movement deleted." };
  } catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "Cash could not be deleted." }; }
}
export async function saveDividendAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const parsed = dividendInput.extend({ id: z.string().uuid().optional(), revision: z.string().regex(/^[a-f0-9]{64}$/).optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Review the asset, payment date, currency and net dividend amount." };
  try {
    const data = parsed.data;
    if (Boolean(data.id) !== Boolean(data.revision)) throw new Error("Refresh the dividend before correcting it.");
    await prepareRates(data.date, [data.currency]);
    const month = await ensureDatedMonth(data.date);
    await saveDividend(month.id, data, data.id && data.revision ? { id: data.id, revision: data.revision } : undefined);
    refreshCash(); return { ok: true, message: data.id ? "Dividend updated." : "Dividend recorded. Cash is now available." };
  } catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "The dividend could not be recorded." }; }
}
export async function deleteDividendAction(input: unknown): Promise<EditActionResult> {
  await requireMutationUser();
  const parsed = z.object({ id: z.string().uuid(), revision: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a valid dividend." };
  try { await removeDividend(parsed.data.id, parsed.data.revision); refreshCash(); return { ok: true, message: "Dividend deleted." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "The dividend could not be deleted." }; }
}

/** Load spendable native balances only when a purchase needs funding. */
export async function getCashFundingBalancesAction(date: string) {
  await requireMutationUser();
  const checked = on.parse(date);
  const state = await getCashState();
  return [...replayCash(state?.legs ?? [],checked).balances].map(([currency,amount])=>({currency,amount:amount.toFixed()}));
}
