"use server";
import { cashFunding as cashFundingContext, prepareCashFundingRates } from "@/modules/portfolio/application/cash";
import { CurrencyRequiredError } from "@/modules/portfolio/domain/currency-settings";
import { cashFundingOptions } from "@/modules/portfolio/application/cash-funding-options";
import type { CashFundingRequest } from "@/modules/portfolio/domain/cash-funding-options";
import { CashBalanceError } from "@/modules/portfolio/domain/cash-ledger";

import { LEGACY_DEBT_PRODUCTS } from "@/modules/portfolio/presentation/asset-classification";

/** Investment server actions validate inputs and scope every write to the authenticated user and dated reporting month. */

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import {
  addPosition,
  editPosition,
  MonthEditError,
  removePosition,
  undoChange,
} from "@/modules/portfolio/application/month-editing";
import { ensureMonthsUpToDate, ensureDatedMonth } from "@/modules/portfolio/application/month-rollover";
import {
  addStockSplit,
  addTransaction,
  liquidatePosition,
  recordExecutedUsdFx,
  removeTransaction,
  updateTransaction,
} from "@/modules/portfolio/application/position-transactions";
import { requireMutationUser } from "@/modules/auth/session";
import { bondDay as day, newInternationalBondSchema } from "@/modules/portfolio/domain/international-bond";
import { brazilianFixedIncomeSchema } from "@/modules/portfolio/domain/brazilian-fixed-income";
import { AVAILABLE_ASSET_KINDS } from "@/modules/portfolio/domain/asset-kinds";
import { ASSET_TYPES } from "@/modules/portfolio/domain/classification";
import { TRANSACTION_KINDS } from "@/modules/portfolio/domain/position-transactions";
import { formatMonthCompact } from "@/modules/portfolio/presentation/portfolio-format";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";

export type EditActionResult =
  | { ok: true; message: string; undoToken?: string; month?: string }
  | { ok: false; message: string; currencyRequest?: "USD" | "EUR" | "BRL"; cashRequest?: CashFundingRequest };

const value = z.string().trim().min(1).max(40);
// Legacy wire key remains null; strategy editing has been retired.
const strategy = z.null();
const monthScope = { monthId: z.string().uuid() };
const label = (max: number) => z.string().trim().min(1).max(max);
const allocationsSchema = z
  .array(
    z.object({
      assetClass: z.string().max(80),
      subclass: z.string().max(80),
      duration: z.string().max(80),
      weightPercent: value,

      ratePercent: z.string().trim().max(12).nullable().optional(),
    }),
  )
  .min(1)
  .max(20);


const newAccountSchema = z
  .object({
    institutionId: z.string().uuid().nullable(),
    institutionName: label(60).nullable(),
    name: label(60),
  })
  .refine((account) => (account.institutionId === null) !== (account.institutionName === null));

const newAssetSchema = z.object({
  fixedIncomeContract: brazilianFixedIncomeSchema.required({ purchaseQuantity: true }).optional(),
  bondContract: newInternationalBondSchema.optional(),
  treasuryMarketRequested: z.boolean().optional(),
  name: label(80),
  kind: z.enum(AVAILABLE_ASSET_KINDS),
  ticker: z.string().trim().max(120).nullable(),
  maturityDate: day.nullable(),
  quoteCheckToken: z.string().min(1).max(4096).nullable(),
  manualPriceBrl: value.nullable(),
  cashAccount: z.boolean().optional(),
  autoIncome: z.boolean().optional(),
  appliedOn: day.nullable().optional(),
});

const addSchema = z.object({
  ...monthScope,
  addition: z
    .object({
      accountId: z.string().uuid().optional(),
      newAccount: newAccountSchema.optional(),
      assetId: z.string().uuid().optional(),
      newAsset: newAssetSchema.optional(),
      value,
      valueKind: z.enum(["quantity", "amount"]).optional(),
      initialKind: z.enum(["OPENING", "CONTRIBUTION"]).optional(),
      executedPriceBrl: value.nullable().optional(),
      purchase: z.object({ amountInvested: value.optional(), contractedRate: value.optional(), side: z.enum(["BUY", "SELL"]).optional(), price: value, commission: value, currency: z.enum(["USD", "EUR", "BRL"]), occurredOn: day }).optional(),
      strategy,
      allocations: z.union([z.tuple([]), allocationsSchema]),
    })
    .refine((addition) => !(addition.accountId && addition.newAccount))
    .refine((addition) => (addition.assetId === undefined) !== (addition.newAsset === undefined)),
});

const editSchema = z.object({
  ...monthScope,

  edit: z.object({
    positionId: z.string().uuid(),
    strategy,
    allocations: allocationsSchema,
    asset: z.object({
      name: label(120),
      maturityDate: day.nullable(),
      cashAccount: z.boolean().optional(),
      autoIncome: z.boolean().optional(),
      assetType: z.enum(ASSET_TYPES).optional(),
      displayProduct: z.enum(LEGACY_DEBT_PRODUCTS).optional(),
    }),
  }),
});

export async function addPositionAction(input: unknown): Promise<EditActionResult> {
  const permission = z.object({ cashFunding: z.object({ day, currency: z.enum(["USD", "EUR", "BRL"]), amount: value, note: z.string().trim().max(128).optional() }).optional() }).safeParse(input);
  return cashFundingContext.run(permission.success ? permission.data.cashFunding : undefined, () => addPositionCore(input));
}
async function addPositionCore(input: unknown): Promise<EditActionResult> {
  const parsed = addSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Review the position fields and try again." };
  }

  return run(async () => {


    const result = await addPosition(parsed.data);
    return { ok: true, message: `Position added to ${formatMonthCompact(result.referenceDate)}.`, undoToken: result.undoToken, month: toMonthParam(result.referenceDate) };
  });
}

export async function editPositionAction(input: unknown): Promise<EditActionResult> {
  const parsed = editSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Review the position fields and try again." };
  }

  return run(async () => {
    const result = await editPosition(parsed.data);
    return { ok: true, message: "Position saved.", undoToken: result.undoToken };
  });
}

export async function removePositionAction(input: unknown): Promise<EditActionResult> {
  const parsed = z.object({ ...monthScope, positionId: z.string().uuid() }).safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Invalid position." };
  }

  return run(async () => {
    const result = await removePosition(parsed.data);
    return { ok: true, message: "Position removed.", undoToken: result.undoToken };
  });
}

const transactionSchema = z.object({
  ...monthScope,
  transaction: z.object({
    positionId: z.string().uuid(),
    kind: z.enum(TRANSACTION_KINDS),
    occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    quantity: z.string().trim().max(40).nullable(),
    unitPriceBrl: z.string().trim().max(40).nullable(),
    amountBrl: z.string().trim().min(1).max(40),
    note: z.string().trim().max(200).nullable().optional(),
  }),
});

const transactionRemovalSchema = z.object({ ...monthScope, transactionId: z.string().uuid() });
const transactionUpdateSchema = transactionSchema.extend({ transactionId: z.string().uuid(), fixedIncome: z.object({ contract: brazilianFixedIncomeSchema.required({ purchaseQuantity: true }), maturityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).optional(), nativeTrade: z.object({ currency: z.enum(["BRL", "USD", "EUR"]), price: value, commission: value, fxBrl: value, userNote: z.string().trim().max(128).optional(), amountInvested: value.optional() }).optional() });

const TRANSACTION_DONE: Record<(typeof TRANSACTION_KINDS)[number], string> = {
  CONTRIBUTION: "Contribution recorded.",
  WITHDRAWAL: "Withdrawal recorded.",
  INCOME: "Return recorded.",
};


export async function addTransactionAction(input: unknown): Promise<EditActionResult> {
  const permission = z.object({ cashFunding: z.object({ day, currency: z.enum(["USD", "EUR", "BRL"]), amount: value, note: z.string().trim().max(128).optional() }).optional() }).safeParse(input);
  return cashFundingContext.run(permission.success ? permission.data.cashFunding : undefined, () => addTransactionCore(input));
}
async function addTransactionCore(input: unknown): Promise<EditActionResult> {
  const parsed = transactionSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Review the transaction fields and try again." };
  }

  return run(async () => {
    const result = await addTransaction(parsed.data);
    return { ok: true, message: TRANSACTION_DONE[parsed.data.transaction.kind], undoToken: result.undoToken };
  });
}


export async function updateTransactionAction(input: unknown): Promise<EditActionResult> {
  const parsed = transactionUpdateSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Review the transaction fields and try again." };
  }

  return run(async () => {
    const result = await updateTransaction(parsed.data);
    return { ok: true, message: "Transaction corrected.", undoToken: result.undoToken };
  });
}


export async function recordExecutedUsdFxAction(input: unknown): Promise<EditActionResult> {
  const parsed = transactionRemovalSchema.extend({ rate: value }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Review the exchange rate." };
  return run(async () => {
    const result = await recordExecutedUsdFx(parsed.data);
    return { ok: true, message: "Executed exchange rate recorded.", undoToken: result.undoToken };
  });
}

export async function removeTransactionAction(input: unknown): Promise<EditActionResult> {
  const parsed = transactionRemovalSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Could not identify the transaction." };
  }

  return run(async () => {
    const result = await removeTransaction(parsed.data);
    return { ok: true, message: "Transaction deleted.", undoToken: result.undoToken };
  });
}

const liquidationSchema = z.object({
  ...monthScope,
  liquidation: z.object({
    positionId: z.string().uuid(),
    occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    amountBrl: z.string().trim().min(1).max(40),
  }),
});


export async function liquidatePositionAction(input: unknown): Promise<EditActionResult> {
  const parsed = liquidationSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false, message: "Review the liquidation fields and try again." };
  }

  return run(async () => {
    const result = await liquidatePosition(parsed.data);
    return { ok: true, message: "Position liquidated.", undoToken: result.undoToken };
  });
}


export async function startPortfolioAction(): Promise<EditActionResult> {
  return run(async () => {
    const outcome = await ensureMonthsUpToDate();

    if (outcome.state === "unavailable") {
      return { ok: false, message: outcome.message };
    }

    return { ok: true, message: "Reporting month created." };
  });
}

export async function undoChangeAction(token: unknown): Promise<EditActionResult> {
  const parsed = z.string().uuid().safeParse(token);

  if (!parsed.success) {
    return { ok: false, message: "This change can no longer be undone." };
  }

  return run(async () => {
    const result = await undoChange(parsed.data);
    return {
      ok: true,
      message: result.deleted ? "Reporting month removed." : "Change undone.",
      month: result.deleted ? undefined : toMonthParam(result.referenceDate),
    };
  });
}

async function run(operation: () => Promise<EditActionResult>): Promise<EditActionResult> {

  await requireMutationUser();

  try {
    const funding = cashFundingContext.getStore();
    if (funding) await ensureDatedMonth(funding.day);
    await prepareCashFundingRates();
    const result = await operation();
    revalidatePath("/");
    revalidatePath("/posicoes");
    revalidatePath("/posicoes/cotacoes");
    revalidatePath("/posicoes/[accountId]/[assetId]", "page");
    return result;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof CurrencyRequiredError) return { ok: false, message: error.message, currencyRequest: error.currency };
    if (error instanceof CashBalanceError) {
      const request = {day:error.day,currency:error.currency,amount:error.shortfall};
      return {ok:false,message:error.message,cashRequest:{...request,...await cashFundingOptions(request)}};
    }
    return {
      ok: false,
      message: error instanceof MonthEditError ? error.message : "Could not complete the operation.",
    };
  }
}

export async function addStockSplitAction(input:unknown):Promise<EditActionResult>{
 const parsed=z.object({assetId:z.string().uuid(),date:day,numerator:z.string().max(20),denominator:z.string().max(20),note:z.string().max(128).optional()}).safeParse(input);
 if(!parsed.success)return {ok:false,message:'Review the split fields.'};
 return run(async()=>{const month=await ensureDatedMonth(parsed.data.date);const result=await addStockSplit({...parsed.data,monthId:month.id});return {ok:true,message:'Split recorded.',undoToken:result.undoToken};});
}
