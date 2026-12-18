"use client";
import { useT } from "@/lib/i18n/provider";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { Picker } from "@/components/ui/picker";
import { DatePicker } from "@/components/ui/date-picker";
import { saveDividendAction } from "@/app/actions/cash";
import { dividendInput, type DividendAsset, type EditableDividend } from "../domain/dividends";
import { requestCurrencyActivation } from "./currency-activation-dialog";
import { useCurrencySettings } from "./currency-settings-context";
import { type CashCurrency } from "../domain/cash-ledger";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { FieldFeedbackProvider } from "./field-feedback";
import { Field, backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";
export function DividendDialog({ assets, edit, onClose }: { assets: DividendAsset[]; edit?: EditableDividend; onClose: () => void }) {
 const tr = useT();

  const { enabled } = useCurrencySettings();
  const router = useRouter(), [busy, start] = useTransition();
  const [assetId, setAssetId] = useState(edit?.assetId ?? ""), [date, setDate] = useState(edit?.date ?? new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState<CashCurrency>(edit?.currency ?? enabled[0]), [amount, setAmount] = useState(edit?.amount ?? "");
  const [requestId] = useState(edit?.requestId ?? crypto.randomUUID()), [error, setError] = useState<string | null>(null);
  const data = { assetId, date, currency, amount: normalizeLocaleNumberInput(amount) ?? "", note: edit?.note ?? "", requestId };
  const checked = dividendInput.safeParse(data);
  const invalid = new Set(checked.success ? [] : checked.error.issues.map(issue => String(issue.path[0])));
  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}>
    <Dialog.Title className="text-base font-semibold">{edit ? tr("Edit dividend") : tr("Add dividend")}</Dialog.Title><Dialog.Description className="sr-only">{tr("Record the net amount received. The dividend is credited to cash in its payment currency.")}</Dialog.Description>
    <FieldFeedbackProvider fields={{ Asset: { valid: !invalid.has("assetId") }, Date: { valid: !invalid.has("date") }, "Net dividend": { valid: !invalid.has("amount") } }}><div className="mt-5 grid gap-4">
      <Field label={tr("Asset")}><Picker aria-label={tr("Dividend asset")} value={assetId || null} onValueChange={async value => { const next = assets.find(asset => asset.id === value)?.currency ?? enabled[0]; if (!edit && !enabled.includes(next) && !await requestCurrencyActivation(next)) return; setAssetId(value); if (!edit) setCurrency(next); }} placeholder={tr("Choose a stock or fund")} translateLabels={false} options={assets.map(asset => ({ value: asset.id, label: asset.name, hint: asset.symbol === asset.name ? undefined : asset.symbol }))}/></Field>
      {!assets.length ? <p className="text-xs text-muted-foreground">{tr("Add a stock or fund trade before recording a dividend.")}</p> : null}
      <Field label={tr("Currency")}><Picker aria-label={tr("Dividend currency")} value={currency} onValueChange={value => setCurrency(value as CashCurrency)} options={enabled.map(value => ({ value, label: value }))}/></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={tr("Date")}><DatePicker aria-label={tr("Dividend payment date")} value={date} onChange={setDate} max={new Date().toISOString().slice(0, 10)}/></Field><Field label={tr("Net dividend ({0})", {"0": String(currency)})}><input aria-label={tr("Net dividend")} inputMode="decimal" className={inputClass} value={amount} placeholder="50.00" onChange={event => setAmount(event.target.value)}/></Field></div>
      {error ? <p role="alert" className="text-xs text-destructive">{tr.error(error)}</p> : null}
    </div></FieldFeedbackProvider>
    <div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={onClose}>{tr("Cancel")}</button><button className={primaryButtonClass} disabled={busy || !checked.success} onClick={() => start(async () => { const result = await saveDividendAction({ ...data, ...(edit ? { id: edit.id, revision: edit.revision } : {}) }); if (result.ok) { onClose(); router.refresh(); } else setError(result.message); })}>{busy ? tr("Saving…") : tr("Save")}</button></div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
