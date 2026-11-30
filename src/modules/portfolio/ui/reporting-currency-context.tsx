"use client";
import {createContext,useContext,type ReactNode} from 'react';
import type {ReportingCurrency} from '../domain/reporting-preference';
const Context=createContext<ReportingCurrency>('USD');
export function ReportingCurrencyProvider({currency,children}:{currency:ReportingCurrency;children:ReactNode}){return <Context value={currency}>{children}</Context>;}
export const useReportingCurrency=()=>useContext(Context);
