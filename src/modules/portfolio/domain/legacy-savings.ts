/** Read-only legacy contract compatibility. No registration or interest calculation engine. */
import { z } from "zod";
import { Prisma } from "@/generated/prisma/browser";
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v && v >= "2000-01-01");
const rate = z.string().regex(/^\d+(\.\d{1,8})?$/).refine((v) => Number(v) <= 1000);
const savingsRateSchema = z.object({ date: day, grossRate: rate, quoteBasis: z.enum(["PA", "AER"]).optional(), netRate: rate.optional(), tierLimit: z.string().max(40).regex(/^\d+(\.\d{1,2})?$/).refine(v => Number(v) <= 1e12).optional(), tierRate: rate.optional(), taxPercent: rate.optional() });
const savingsEventSchema = z.object({ id: z.string().uuid(), date: day, kind: z.enum(["DEPOSIT", "WITHDRAWAL", "BALANCE"]), amount: rate.refine((v) => Number(v) > 0 && new Prisma.Decimal(v).decimalPlaces() <= 2), lotId: z.string().uuid().optional(), fx: z.string().optional() });
// Amounts, unlike percentages, can exceed 1,000.
export const savingsBalance = z.string().regex(/^\d+(\.\d{1,2})?$/).refine(v=>Number(v)<=1e12);
const savingsSchema = z.object({ kind: z.literal("SAVINGS"), archived: z.boolean().optional(), currency: z.enum(["BRL", "USD", "EUR"]), country: z.string().trim().min(2).max(60), product: z.enum(["CDI", "INSTANT", "FLEXIBLE"]), startDate: day, openingType: z.enum(["DEPOSIT", "BALANCE"]), rates: z.array(savingsRateSchema).min(1).max(1000), events: z.array(savingsEventSchema.extend({ amount: savingsBalance })).min(1).max(10000) }).superRefine((s, ctx) => {
    if(s.events.some(e=>e.kind!=="BALANCE"&&Number(e.amount)<=0))ctx.addIssue({code:"custom",message:"Deposits and withdrawals must be positive."});
    if (s.product === "CDI" && (s.currency !== "BRL" || s.country !== "Brazil"))
        ctx.addIssue({ code: "custom", message: "CDI savings require BRL and Brazil." });
    if (s.product === "INSTANT" && (s.currency !== "EUR" || s.country !== "Ireland"))
        ctx.addIssue({ code: "custom", message: "Irish Instant Access Savings requires EUR." });
    if (s.product === "FLEXIBLE" && s.currency === "BRL")
        ctx.addIssue({ code: "custom", message: "Flexible Cash Funds supports EUR or USD." });
    if (s.rates.some((r) => r.date < s.startDate || (s.product === "FLEXIBLE" && (r.netRate === undefined || Number(r.netRate) > Number(r.grossRate))) || (r.taxPercent !== undefined && Number(r.taxPercent) > 100) || (s.product === "INSTANT" && !r.quoteBasis)))
        ctx.addIssue({ code: "custom", message: "Review the dated gross/net rates and withholding tax." });
    if (s.events.some((e) => e.date < s.startDate) || new Set(s.events.map(e => e.id)).size !== s.events.length || new Set(s.rates.map(r => r.date)).size !== s.rates.length || !s.rates.some(r => r.date === s.startDate))
        ctx.addIssue({ code: "custom", message: "Savings history must start at the opening date, without duplicate entries." });
});
export type Savings = z.infer<typeof savingsSchema>;
export function readSavings(value: unknown): Savings | null { const result = savingsSchema.safeParse(value); return result.success ? result.data : null; }
