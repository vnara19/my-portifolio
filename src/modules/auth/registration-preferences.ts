import { APP_LOCALES } from "@/lib/i18n/locale";
import { BENCHMARKS } from "@/modules/portfolio/domain/benchmark";
import { z } from "zod";
import { CASH_CURRENCIES } from "@/modules/portfolio/domain/cash-ledger";
export const registrationPreferences = z.object({
  financialAge:z.number().int().min(16).max(100).optional(),
  financialEarnings:z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).optional(),
  financialCurrency:z.enum(CASH_CURRENCIES).optional(),
  benchmark: z.enum(BENCHMARKS).default("SP500"),
  locale: z.enum(APP_LOCALES).default("en"),
  reportingCurrency: z.enum(CASH_CURRENCIES),
  enabledCurrencies: z.array(z.enum(CASH_CURRENCIES)).min(1).max(3).transform(value => [...new Set(value)]),
  riskFreeRate: z.number().finite().min(0).max(100).refine(value => Math.abs(Math.round(value * 100) - value * 100) < 1e-6),
}).refine(value => [value.financialAge,value.financialEarnings,value.financialCurrency].every(v=>v===undefined)||[value.financialAge,value.financialEarnings,value.financialCurrency].every(v=>v!==undefined)&&value.enabledCurrencies.includes(value.financialCurrency!), "Complete the age, income and enabled income currency.").refine(value => value.enabledCurrencies.includes(value.reportingCurrency), "The main currency must be enabled.").refine(value => value.benchmark !== "CDI" || value.enabledCurrencies.includes("BRL"), "Enable BRL before selecting CDI as the benchmark.");
