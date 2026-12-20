"use client";
import { useIntlLocale } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { useRef, useState } from "react";
import { showAppToast } from "@/components/product/app-toaster";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { confirmCashReceiptAction } from "@/app/actions/cash";
import type { CashNotification } from "../application/get-cash-notifications";
import { Picker } from "@/components/ui/picker";
import { useCurrencySettings } from "./currency-settings-context";
import type { CashCurrency } from "../domain/cash-ledger";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

export function NotificationsDialog({ open, onOpenChange, receipts, unavailable = false, onConfirmed }: { open: boolean; onOpenChange: (open: boolean) => void; receipts: CashNotification[]; unavailable?: boolean; onConfirmed?: (key: string) => void }) {
 const intl = useIntlLocale();

 const tr = useT();

  const router = useRouter(), [busy, setBusy] = useState(false), saving = useRef(false);
  const [selected, setSelected] = useState<CashNotification | null>(null), [amount, setAmount] = useState(""), [date, setDate] = useState(""), [error, setError] = useState<string | null>(null);
  const { enabled } = useCurrencySettings();
  const [currency, setCurrency] = useState<CashCurrency>("USD");
  const changeOpen = (value: boolean) => { if (!value) { setSelected(null); setError(null); } onOpenChange(value); };
  const save = async () => {
    if (saving.current) return;
    setError(null); const value = normalizeLocaleNumberInput(amount);
    if (!selected || value === null || !date) { setError("Enter the received amount and date."); return; }
    const receipt = selected;
    saving.current = true; setBusy(true);
    try {
      const result = await confirmCashReceiptAction({ key: receipt.key, amount: value, date, ...(receipt.kind === "DIVIDEND" ? { currency } : {}) });
      if (!result.ok) { setError(result.message); return; }
      onConfirmed?.(receipt.key);
      setSelected(null); onOpenChange(false);
      showAppToast({tone:"success",title:tr(result.message)});
      router.refresh();
    } catch { setError("The receipt could not be confirmed."); }
    finally { saving.current = false; setBusy(false); }
  };
  return <Dialog.Root open={open} onOpenChange={changeOpen}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}>
    <Dialog.Title className="text-base font-semibold">{selected ? tr("Confirm receipt") : tr("Notifications")}</Dialog.Title><Dialog.Description className="sr-only">{tr("Review pending payments and confirm the actual amount received.")}</Dialog.Description>
    {selected ? <div className="mt-5 grid gap-4"><p className="text-sm">{selected.name} <span className="text-muted-foreground">· {selected.currency}</span></p>{selected.kind === "DIVIDEND" ? <p className="text-[11px] text-muted-foreground">{tr("Declared gross:") + " "}{new Intl.NumberFormat(intl, { style: "currency", currency: selected.currency, currencyDisplay: "code" }).format(Number(selected.expectedAmount))}</p> : null}{selected.kind === "DIVIDEND" ? <label className="grid gap-1.5 text-xs">{tr("Received currency")}<Picker disabled={busy} aria-label={tr("Received currency")} value={currency} onValueChange={value => { setCurrency(value as CashCurrency); setAmount(""); }} options={enabled.map(value => ({ value, label: value }))}/></label> : null}<label className="grid gap-1.5 text-xs">{selected.kind === "DIVIDEND" ? tr("Net amount received") : tr("Received amount")}<input disabled={busy} aria-label={tr("Received amount")} className={inputClass} inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></label><label className="grid gap-1.5 text-xs">{tr("Received date")}<DatePicker disabled={busy} aria-label={tr("Received date")} value={date} onChange={setDate} max={new Date().toISOString().slice(0, 10)} /></label>{error ? <p role="alert" className="text-xs text-destructive">{tr.error(error)}</p> : null}</div> : unavailable ? <p role="status" className="mt-5 text-sm text-muted-foreground">{tr("Notifications are temporarily unavailable. Please try again later.")}</p> : receipts.length ? <div className="mt-5"><h2 className="mb-2 text-xs font-medium text-muted-foreground">{tr("Pending receipts ·") + " "}{receipts.length}</h2><div className="divide-y divide-border">{receipts.map(receipt => <div key={receipt.key} className="flex flex-wrap items-center gap-3 py-4"><div className="min-w-0 flex-1"><p className="text-xs font-medium">{receipt.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{receipt.kind === "COUPON" ? tr("Coupon") : receipt.kind === "DIVIDEND" ? tr("Dividend") : tr("Redemption")} · {receipt.scheduledOn.split("-").reverse().join("/")}</p></div><span className="font-mono text-xs">{receipt.expectedAmount === null ? "—" : new Intl.NumberFormat(intl, { style: "currency", currency: receipt.currency, currencyDisplay: "code" }).format(Number(receipt.expectedAmount))}</span><button disabled={busy} className={secondaryButtonClass} onClick={() => { setSelected(receipt); setCurrency(enabled.includes(receipt.currency as CashCurrency) ? receipt.currency as CashCurrency : enabled[0]); setAmount(receipt.kind === "DIVIDEND" && !enabled.includes(receipt.currency as CashCurrency) ? "" : receipt.expectedAmount ?? ""); setDate(receipt.scheduledOn); setError(null); }}>{tr("Confirm receipt")}</button></div>)}</div></div> : <p className="mt-5 py-5 text-center text-sm text-muted-foreground">{tr("No notifications.")}</p>}
    <div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} onClick={() => changeOpen(false)}>{tr("Close")}</button>{selected ? <><button disabled={busy} className={secondaryButtonClass} onClick={() => { setSelected(null); setError(null); }}>{tr("Back")}</button><button disabled={busy || !date || !amount.trim()} className={primaryButtonClass} onClick={save}>{busy ? tr("Saving…") : tr("Confirm receipt")}</button></> : null}</div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
