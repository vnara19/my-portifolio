"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { confirmCashReceiptAction } from "@/app/actions/cash";
import type { PendingCashReceipt } from "../application/cash-receipts";
import { formatCurrency, normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

export function NotificationsDialog({ open, onOpenChange, receipts, unavailable = false }: { open: boolean; onOpenChange: (open: boolean) => void; receipts: PendingCashReceipt[]; unavailable?: boolean }) {
  const router = useRouter(), [busy, start] = useTransition();
  const [selected, setSelected] = useState<PendingCashReceipt | null>(null), [amount, setAmount] = useState(""), [date, setDate] = useState(""), [error, setError] = useState<string | null>(null);
  const changeOpen = (value: boolean) => { if (!busy) { if (!value) { setSelected(null); setError(null); } onOpenChange(value); } };
  const save = () => start(async () => {
    setError(null); const value = normalizeLocaleNumberInput(amount);
    if (!selected || value === null || !date) { setError("Enter the received amount and date."); return; }
    const result = await confirmCashReceiptAction({ key: selected.key, amount: value, date });
    if (!result.ok) { setError(result.message); return; }
    setSelected(null); router.refresh();
  });
  return <Dialog.Root open={open} onOpenChange={changeOpen}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}>
    <Dialog.Title className="text-base font-semibold">{selected ? "Confirm receipt" : "Notifications"}</Dialog.Title><Dialog.Description className="sr-only">Review pending payments and confirm the actual amount received.</Dialog.Description>
    {selected ? <div className="mt-5 grid gap-4"><p className="text-sm">{selected.name} <span className="text-muted-foreground">· {selected.currency}</span></p><label className="grid gap-1.5 text-xs">Received amount<input aria-label="Received amount" className={inputClass} inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></label><label className="grid gap-1.5 text-xs">Received date<DatePicker aria-label="Received date" value={date} onChange={setDate} max={new Date().toISOString().slice(0, 10)} /></label>{error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}</div> : unavailable ? <p role="status" className="mt-5 text-sm text-muted-foreground">Notifications are temporarily unavailable. Please try again later.</p> : receipts.length ? <div className="mt-5"><h2 className="mb-2 text-xs font-medium text-muted-foreground">Pending receipts · {receipts.length}</h2><div className="divide-y divide-border">{receipts.map(receipt => <div key={receipt.key} className="flex flex-wrap items-center gap-3 py-4"><div className="min-w-0 flex-1"><p className="text-xs font-medium">{receipt.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{receipt.kind === "COUPON" ? "Coupon" : "Redemption"} · {receipt.scheduledOn.split("-").reverse().join("/")}</p></div><span className="font-mono text-xs">{receipt.expectedAmount === null ? "—" : formatCurrency(Number(receipt.expectedAmount), receipt.currency)}</span><button className={secondaryButtonClass} onClick={() => { setSelected(receipt); setAmount(receipt.expectedAmount ?? ""); setDate(receipt.scheduledOn); setError(null); }}>Confirm receipt</button></div>)}</div></div> : <p className="mt-5 py-5 text-center text-sm text-muted-foreground">No notifications.</p>}
    <div className="mt-6 flex justify-end gap-2">{selected ? <><button disabled={busy} className={secondaryButtonClass} onClick={() => { setSelected(null); setError(null); }}>Back</button><button disabled={busy || !date || !amount.trim()} className={primaryButtonClass} onClick={save}>{busy ? "Saving…" : "Confirm receipt"}</button></> : <Dialog.Close className={secondaryButtonClass}>Close</Dialog.Close>}</div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
