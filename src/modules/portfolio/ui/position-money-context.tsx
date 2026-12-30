"use client";
import { useIntlLocale } from "@/lib/i18n/formatters";

import { createContext, useContext, type ReactNode } from "react";
import type { MoneyCurrency } from "../domain/position-money";
const CurrencyContext=createContext<MoneyCurrency>("BRL");
export function PositionMoneyProvider({currency,children}:{currency:MoneyCurrency;children:ReactNode}){return <CurrencyContext.Provider value={currency}>{children}</CurrencyContext.Provider>;}
export function usePositionMoney(){
 const intl = useIntlLocale();

 const currency=useContext(CurrencyContext);
 const formatBrl=(value:number,options?:{compact?:boolean})=>new Intl.NumberFormat(intl,{style:"currency",currency,notation:options?.compact?"compact":"standard",maximumFractionDigits:options?.compact?1:2}).format(value);
 const formatPriceBrl=(value:number)=>new Intl.NumberFormat(intl,{style:"currency",currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
 const formatSignedBrl=(value:number)=>new Intl.NumberFormat(intl,{style:"currency",currency,maximumFractionDigits:2,signDisplay:"exceptZero"}).format(value);
 const formatAxis=(value:number)=>new Intl.NumberFormat(intl,{notation:"compact",maximumFractionDigits:1}).format(value);
 return {currency,formatAxis,formatBrl,formatPriceBrl,formatSignedBrl,formatEstimatedPrice:formatPriceBrl};
}
