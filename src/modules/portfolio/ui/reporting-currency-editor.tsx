"use client";
import { useT } from "@/lib/i18n/provider";


import { useState, useTransition } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr";
import { Combobox, ComboboxContent, ComboboxItem, ComboboxList, ComboboxTrigger } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { saveReportingCurrencyAction } from "@/app/actions/reporting-currency";
import { parseReportingCurrency, type ReportingCurrency } from "../domain/reporting-preference";
import { useCurrencySettings } from "./currency-settings-context";
import { useReportingCurrency } from "./reporting-currency-context";

const CURRENCY_OPTIONS: ReportingCurrency[] = ["USD", "EUR", "BRL"];
const CURRENCY_LABELS = { USD: "USD · US Dollar", EUR: "EUR · Euro", BRL: "BRL · Brazilian Real" };

export function ReportingCurrencyEditor() {
 const tr = useT();

  const currency = useReportingCurrency();
  const { enabled } = useCurrencySettings();
  const [draft, setDraft] = useState<ReportingCurrency>(currency);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);

  return <section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-6" aria-label={tr("Portfolio Currency")}>
    <h2 className="text-base font-semibold">{tr("Portfolio Currency")}</h2>
    <p className="mt-2 text-xs leading-5 text-muted-foreground">{tr("Currency for portfolio values, gains, returns and risk comparisons. Asset Currency views keep each instrument’s own currency.")}</p>
    <div className="mt-4">
      <span id="portfolio-currency-label" className="block text-xs text-muted-foreground">{tr("Main Currency")}</span>
      <Combobox<ReportingCurrency> items={CURRENCY_OPTIONS.filter(code => enabled.includes(code))} filter={null} value={draft} disabled={pending}
        itemToStringLabel={option => CURRENCY_LABELS[option]}
        onValueChange={value => { const next = parseReportingCurrency(value); if (next) { setDraft(next); setMessage(null); } }}>
        <ComboboxTrigger aria-label={tr("Main portfolio currency")} aria-describedby="portfolio-currency-label"
          className="mt-2 flex min-h-10 w-full items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2 text-left text-sm text-foreground transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring/50 data-popup-open:border-primary/60 disabled:cursor-not-allowed disabled:opacity-50">
          <span>{CURRENCY_LABELS[draft]}</span>
          <CaretDownIcon aria-hidden="true" size={14} className="shrink-0 text-muted-foreground transition-transform data-[popup-open]:rotate-180" />
        </ComboboxTrigger>
        <ComboboxContent aria-label={tr("Portfolio currencies")} className="w-[var(--anchor-width)]">
          <ComboboxList>
            {(option: ReportingCurrency) => <ComboboxItem key={option} value={option} className="min-h-10 text-sm data-[selected]:bg-primary/10 data-[selected]:text-primary">{CURRENCY_LABELS[option]}</ComboboxItem>}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
    <div className="mt-4 flex justify-end">
      <Button disabled={pending || draft === currency} onClick={() => start(async () => {
        setMessage(await saveReportingCurrencyAction(draft));
      })}>{pending ? tr("Saving…") : tr("Save Currency")}</Button>
    </div>
    {message ? <p role={message.ok ? "status" : "alert"} className="mt-3 text-xs text-muted-foreground">{(message.ok ? tr(message.message) : tr.error(message.message))}</p> : null}
  </section>;
}
