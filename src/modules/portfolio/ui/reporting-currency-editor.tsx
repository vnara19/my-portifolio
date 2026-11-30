"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { saveReportingCurrencyAction } from "@/app/actions/reporting-currency";
import { parseReportingCurrency, type ReportingCurrency } from "../domain/reporting-preference";
import { useReportingCurrency } from "./reporting-currency-context";

export function ReportingCurrencyEditor() {
  const currency = useReportingCurrency();
  const [draft, setDraft] = useState<ReportingCurrency>(currency);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);

  return <section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-6" aria-label="Portfolio Currency">
    <h2 className="text-base font-semibold">Portfolio Currency</h2>
    <p className="mt-2 text-xs leading-5 text-muted-foreground">Currency for portfolio values, gains, returns and risk comparisons. Asset Currency views keep each instrument’s own currency.</p>
    <label className="mt-4 block text-xs text-muted-foreground">Main Currency
      <select aria-label="Main portfolio currency" value={draft} disabled={pending}
        onChange={event => { setDraft(parseReportingCurrency(event.target.value) ?? currency); setMessage(null); }}
        className="mt-2 block h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
        <option value="USD">USD · US Dollar</option>
        <option value="EUR">EUR · Euro</option>
        <option value="BRL">BRL · Brazilian Real</option>
      </select>
    </label>
    <div className="mt-4 flex justify-end">
      <Button disabled={pending || draft === currency} onClick={() => start(async () => {
        setMessage(await saveReportingCurrencyAction(draft));
      })}>{pending ? "Saving…" : "Save Currency"}</Button>
    </div>
    {message ? <p role={message.ok ? "status" : "alert"} className="mt-3 text-xs text-muted-foreground">{message.message}</p> : null}
  </section>;
}
