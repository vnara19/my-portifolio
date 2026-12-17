"use server";
import { cashFunding as cashFundingContext, prepareCashFundingRates } from "@/modules/portfolio/application/cash";
import { ensureDatedMonth } from "@/modules/portfolio/application/month-rollover";
import { CurrencyRequiredError } from "@/modules/portfolio/domain/currency-settings";
import { CashBalanceError } from "@/modules/portfolio/domain/cash-ledger";
import { MonthEditError } from "@/modules/portfolio/application/month-editing";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireMutationUser } from "@/modules/auth/session";
import { createSavings, changeSavings, savingsState } from "@/modules/portfolio/application/savings";
import { savingsSchema, savingsAmount, savingsBalance, savingsRateSchema } from "@/modules/portfolio/domain/savings";
import type { EditActionResult } from "./edit-month";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";
import { getUserDb } from "@/lib/user-db";
import { readSavings } from "@/modules/portfolio/domain/savings";
const create = z.object({ name: z.string().trim().min(1).max(80), amount: savingsAmount, terms: savingsSchema });
const change = z.object({ assetId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kind: z.enum(["DEPOSIT", "WITHDRAWAL", "BALANCE", "RATE"]), amount: savingsBalance.optional(), lotId: z.string().uuid().optional(), rate: savingsRateSchema.optional() });
async function run(operation: () => Promise<{
    referenceDate: Date;
    undoToken: string;
}>): Promise<EditActionResult> { await requireMutationUser(); try {
    const funding = cashFundingContext.getStore();
    if (funding) await ensureDatedMonth(funding.day);
    await prepareCashFundingRates();
    const result = await operation();
    revalidatePath("/");
    revalidatePath("/posicoes");
    revalidatePath("/posicoes/[accountId]/[assetId]", "page");
    return { ok: true, message: "Savings updated.", undoToken: result.undoToken, month: toMonthParam(result.referenceDate) };
}
catch (error) {
    unstable_rethrow(error);
    if (error instanceof CurrencyRequiredError) return { ok: false, message: error.message, currencyRequest: error.currency };
    if (error instanceof CashBalanceError) return { ok: false, message: error.message, cashRequest: { day: error.day, currency: error.currency, amount: error.shortfall } };
    return { ok: false, message: error instanceof z.ZodError ? "Review the Savings fields." : error instanceof MonthEditError ? error.message : "Savings could not be saved." };
} }
export async function createSavingsAction(input: unknown): Promise<EditActionResult> { return cashFundingContext.run(funding(input), () => createSavingsCore(input)); }
function funding(input: unknown) { const parsed = z.object({ cashFunding: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), currency: z.enum(["USD", "EUR", "BRL"]), amount: z.string().max(48) }).optional() }).safeParse(input); return parsed.success ? parsed.data.cashFunding : undefined; }
async function createSavingsCore(input: unknown) { const parsed = create.safeParse(input); if (!parsed.success)
    return { ok: false as const, message: "Review the Savings fields." }; return run(() => createSavings(parsed.data)); }
export async function changeSavingsAction(input: unknown): Promise<EditActionResult> { return cashFundingContext.run(funding(input), () => changeSavingsCore(input)); }
async function changeSavingsCore(input: unknown) { const parsed = change.safeParse(input); if (!parsed.success)
    return { ok: false as const, message: "Review the Savings fields." }; return run(() => changeSavings(parsed.data)); }

/** Load the current owned Savings ledger, independently of the viewed reporting month. */
export async function getSavingsManagerAction(assetId: string) {
    await requireMutationUser();
    if (!z.string().uuid().safeParse(assetId).success) return { ok: false as const, message: "Savings not found." };
    const db = await getUserDb();
    const asset = await db?.asset.findUnique({ where: { id: assetId }, select: { fixedIncomeContract: true } });
    const terms = readSavings(asset?.fixedIncomeContract);
    if (!db || !terms || terms.archived) return { ok: false as const, message: "Savings not found." };
    try {
        const state = await savingsState(db, terms, new Date().toISOString().slice(0, 10));
        return { ok: true as const, terms, state };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: true as const, terms, state: null, message: "The latest balance is unavailable. You can still record the bank's balance." };
    }
}
