"use client";
import { useMemo } from "react";
import { useIntlLocale } from "./provider";
import * as money from "@/modules/portfolio/presentation/portfolio-format";
import { formatChartDay } from "@/modules/portfolio/presentation/chart-date";
import { formatDay } from "@/modules/portfolio/presentation/maturity";
import { monthLabel, monthRangeLabel, formatQuantity } from "@/modules/portfolio/presentation/position-page";
export { useIntlLocale } from "./provider";
/** Formatting only: accounting references, parsers and raw form values are unchanged. */
export function useFormatters(){const locale=useIntlLocale();return useMemo(()=>({
 monthLabel:(month:string)=>monthLabel(month,locale),
 monthRangeLabel:(first:string,last:string)=>monthRangeLabel(first,last,locale),
 formatBrl:(value:number,options?:{compact?:boolean})=>money.formatBrl(value,options,locale),
 formatPriceBrl:(value:number)=>money.formatPriceBrl(value,locale),
 formatSharePercent:(value:number)=>money.formatSharePercent(value,locale),
 formatPercent:(value:number)=>money.formatPercent(value,locale),
 formatMonthCompact:(date:Date)=>money.formatMonthCompact(date,locale),
 formatMonth:(date:Date,short=false)=>money.formatMonth(date,short,locale),
 formatCurrency:(value:number,currency:"USD"|"EUR"|"BRL",signed=false,decimals=2)=>money.formatCurrency(value,currency,signed,decimals,locale),
 formatUnitPrice:(value:number,currency:"USD"|"EUR"|"BRL")=>money.formatUnitPrice(value,currency,locale),
 formatChartDay:(day:string)=>formatChartDay(day,locale),
 formatDay:(date:Date)=>formatDay(date,locale),
 formatQuantity:(quantity:number,symbol:string|null,ticker:string|null)=>formatQuantity(quantity,symbol,ticker,locale),
}),[locale]);}
