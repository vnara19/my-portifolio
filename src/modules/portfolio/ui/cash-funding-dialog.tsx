"use client";
import { useT } from "@/lib/i18n/provider";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { cashDecimal, type CashCurrency } from "../domain/cash-ledger";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

type Funding = { day: string; currency: CashCurrency; amount: string };
type Request = Funding & { id: string; resolve: (value: Funding | undefined) => void };
let pending: Request | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => pending;
const serverSnapshot = () => null;
const emit = () => listeners.forEach(listener => listener());
function finish(value?: Funding) { const active = pending; pending = null; emit(); active?.resolve(value); }
export function requestCashFunding(funding: Funding): Promise<Funding | undefined> {
  if (pending) return Promise.resolve(undefined);
  return new Promise(resolve => { pending = { ...funding, id: crypto.randomUUID(), resolve }; emit(); });
}
export function CashFundingDialog() {
  const request = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => () => finish(), []);
  return request ? <FundingPrompt key={request.id} request={request} /> : null;
}
function FundingPrompt({ request }: { request: Request }) {
 const tr = useT();

  const [date, setDate] = useState(request.day), [amount, setAmount] = useState(request.amount), [error, setError] = useState<string | null>(null);
  const add = () => {
    const value = normalizeLocaleNumberInput(amount);
    if (!date || date > request.day || value === null || cashDecimal(value).lt(request.amount)) { setError(`Add at least ${request.currency} ${request.amount}, dated on or before ${request.day.split("-").reverse().join("/")}.`); return; }
    finish({ day: date, currency: request.currency, amount: value });
  };
  return <Dialog.Root open onOpenChange={open => { if (!open) finish(); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={centeredPopupClass}>
    <Dialog.Title className="text-base font-semibold">{tr("Insufficient") + " "}{request.currency} {" " + tr("cash")}</Dialog.Title>
    <Dialog.Description className="mt-2 text-sm text-muted-foreground">{tr("Add a cash deposit to complete this purchase?")}</Dialog.Description>
    <div className="mt-5 grid gap-4"><label className="grid gap-1.5 text-xs">{tr("Deposit amount (")}{request.currency})<input autoFocus aria-label={tr("Deposit amount")} inputMode="decimal" className={inputClass} value={amount} onChange={event => setAmount(event.target.value)} /></label><label className="grid gap-1.5 text-xs">{tr("Deposit date")}<DatePicker placeholder={tr("dd/mm/yyyy")} aria-label={tr("Deposit date")} value={date} onChange={setDate} max={request.day} /></label>{error ? <p role="alert" className="text-xs text-destructive">{tr.error(error)}</p> : null}</div>
    <div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} onClick={() => finish()}>{tr("Cancel")}</button><button className={primaryButtonClass} onClick={add}>{tr("Add")}</button></div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
