"use client";
import { useT } from "@/lib/i18n/provider";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { saveEnabledCurrenciesAction } from "@/app/actions/currencies";
import { CASH_CURRENCIES, type CashCurrency } from "../domain/cash-ledger";
import { useCurrencySettings } from "./currency-settings-context";
export function CurrencySettingsEditor() {
 const tr = useT();

  const { enabled, locked } = useCurrencySettings(), router = useRouter();
  const [draft, setDraft] = useState<CashCurrency[]>(enabled), [busy, start] = useTransition(), [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const names = { USD: "US Dollar", EUR: "Euro", BRL: "Brazilian Real" };
  return <section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-6" aria-label={tr("Currencies")}><h2 className="text-base font-semibold">{tr("Currencies")}</h2><p className="mt-2 text-xs leading-5 text-muted-foreground">{tr("Choose currencies for cash, dividends and additional value displays. Assets keep their payment currency. Crypto trades use USD.")}</p><div className="mt-4 grid gap-2 sm:grid-cols-3">{CASH_CURRENCIES.map(code => <label key={code} className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-3 py-2 text-xs"><input type="checkbox" aria-label={tr("Enable {0}", {"0": String(code)})} checked={draft.includes(code)} disabled={busy || locked.includes(code)} onChange={event => setDraft(current => event.target.checked ? [...current, code] : current.filter(value => value !== code))} className="size-4 accent-primary focus-visible:ring-2 focus-visible:ring-ring/50"/><span><span className="block font-medium">{code} · {tr(names[code])}</span>{locked.includes(code) ? <span className="mt-1 block text-[10px] text-muted-foreground">{tr("In use")}</span> : null}</span></label>)}</div><p className="mt-3 text-[11px] leading-5 text-muted-foreground">{tr("The main currency and currencies with assets or history cannot be disabled.")}</p><div className="mt-4 flex justify-end"><Button disabled={busy || !draft.length || CASH_CURRENCIES.every(code => draft.includes(code) === enabled.includes(code))} onClick={() => start(async () => { const result = await saveEnabledCurrenciesAction(draft); setMessage(result); if (result.ok) router.refresh(); })}>{busy ? tr("Saving…") : tr("Save Currencies")}</Button></div>{message ? <p role={message.ok ? "status" : "alert"} className={`mt-3 text-xs ${message.ok ? "text-primary" : "text-destructive"}`}>{(message.ok ? tr(message.message) : tr.error(message.message))}</p> : null}</section>;
}
