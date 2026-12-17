"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { CurrencySettings } from "../domain/currency-settings";
const Context = createContext<CurrencySettings>({ enabled: ["USD","EUR","BRL"], locked: [] });
export function CurrencySettingsProvider({ settings, children }: { settings: CurrencySettings; children: ReactNode }) { return <Context value={settings}>{children}</Context>; }
export const useCurrencySettings = () => useContext(Context);
