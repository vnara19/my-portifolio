"use client";

import { useT } from "@/lib/i18n/provider";
import { englishLabel } from "@/lib/english-labels";
import { tv } from "tailwind-variants";
import { createContext, useContext, useMemo, type ReactNode } from "react";
export const fieldFeedbackBadge = tv({ base: "inline-flex shrink-0 items-center gap-1 tracking-normal normal-case", variants: { valid: { true: "text-primary", false: "text-destructive" } } });
export type FieldFeedback = { valid: boolean; message?: string; automatic?: boolean };
const Context = createContext<Record<string, FieldFeedback>>({});
export const fieldKey = (label: string) => label.replace(/\s*\([^)]*\)/g, "").trim().toLowerCase();
export function FieldFeedbackProvider({ fields, children }: { fields: Record<string, FieldFeedback>; children: ReactNode }) {
  const tr = useT();
  // Cache localized aliases by key set; typing changes validity, not label identity.
  const keys = JSON.stringify(Object.keys(fields));
  const aliases = useMemo(() => (JSON.parse(keys) as string[]).flatMap(key => {
    const base = key.replace(/\s*\([^)]*\)/g, "").trim();
    const units = ["", "USD", "EUR", "BRL", "USD / EUR", "%"];
    const labels = [key,base,englishLabel(key),tr(key),tr(englishLabel(key)),tr(`${base} ({0})`,{0:""}),...units.map(unit=>tr(`${base} (${unit})`))];
    return [...new Set(labels)].map(label => [fieldKey(label),key] as const);
  }), [keys,tr]);
  return <Context.Provider value={Object.fromEntries(aliases.map(([alias,key])=>[alias,fields[key]]))}>{children}</Context.Provider>;
}
export function useFieldFeedback(label: string) { return useContext(Context)[fieldKey(label)]; }
