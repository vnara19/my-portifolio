import {pensionDetailsSchema} from './irish-pension';
import {z} from 'zod';
import {transactionFileRow} from './transaction-file';
import {AVAILABLE_ASSET_KINDS} from './asset-kinds';
import {brazilianFixedIncomeSchema} from './brazilian-fixed-income';
import {newInternationalBondSchema} from './international-bond';
const text=z.string().trim().min(1).max(80),decimal=z.string().max(48);
export const importAddition=z.object({
 accountId:z.string().uuid().optional(),assetId:z.string().uuid().optional(),
 newAsset:z.object({name:text,kind:z.enum(AVAILABLE_ASSET_KINDS),ticker:z.string().max(120).nullable(),maturityDate:z.string().max(10).nullable(),quoteCheckToken:z.string().max(4096).nullable(),manualPriceBrl:decimal.nullable(),autoIncome:z.boolean().optional(),appliedOn:z.string().max(10).optional(),fixedIncomeContract:brazilianFixedIncomeSchema.optional(),bondContract:newInternationalBondSchema.optional(),treasuryMarketRequested:z.boolean().optional()}).optional(),
 value:decimal,valueKind:z.enum(['quantity','amount']).optional(),initialKind:z.enum(['OPENING','CONTRIBUTION']).optional(),strategy:z.null(),
 allocations:z.array(z.object({assetClass:text,subclass:text,duration:text,weightPercent:decimal,ratePercent:decimal.nullable().optional()})).max(20),
 purchase:z.object({side:z.enum(['BUY','SELL']).optional(),price:decimal,commission:decimal,currency:z.enum(['USD','EUR','BRL']),occurredOn:z.string().max(10),amountInvested:decimal.optional(),contractedRate:decimal.optional()}).optional(),
}).refine(value=>Boolean(value.assetId)!==Boolean(value.newAsset),'Choose an existing asset or complete its details.').refine(value=>!['brl-cash','usd-balance','eur-balance','savings'].includes(value.newAsset?.kind??''),'Record cash as a cash movement.');
export const transactionImportRequest=z.object({
 rows:z.array(transactionFileRow).min(1).max(5000),replace:z.boolean(),
 pensions:z.record(z.string().max(120),pensionDetailsSchema).default({}),
 bindings:z.record(z.string().max(120),z.string().uuid()).default({}),
 prepared:z.record(z.string().regex(/^\d+$/),z.object({monthId:z.string().uuid(),addition:importAddition})).default({}),
});
export type TransactionImportRequest=Omit<z.infer<typeof transactionImportRequest>, "pensions"> & {pensions?:z.infer<typeof transactionImportRequest>["pensions"]};
