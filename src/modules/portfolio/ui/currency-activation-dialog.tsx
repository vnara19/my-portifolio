"use client";
import { useT } from "@/lib/i18n/provider";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { saveEnabledCurrenciesAction } from "@/app/actions/currencies";
import type { CashCurrency } from "../domain/cash-ledger";
import { backdropClass, centeredPopupClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";
type Request = { currency: CashCurrency; resolve: (value: boolean) => void };
let pending: Request | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(fn => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function finish(value = false) { const active = pending; pending = null; emit(); active?.resolve(value); }
export function requestCurrencyActivation(currency: CashCurrency): Promise<boolean> {
  if (pending) return Promise.resolve(false);
  return new Promise(resolve => { pending = { currency, resolve }; emit(); });
}
export function CurrencyActivationDialog() {
 const tr = useT();

  const request = useSyncExternalStore(subscribe, () => pending, () => null), router = useRouter();
  const [busy, start] = useTransition(), [error, setError] = useState<string | null>(null);
  useEffect(() => () => finish(), []);
  return <Dialog.Root open={request !== null} onOpenChange={open => { if (!open && !busy) { setError(null); finish(); } }}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr("Enable") + " "}{request?.currency}?</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">{tr("This transaction uses") + " "}{request?.currency}{tr(". Enable it for cash and payments. Enabling a currency does not deposit money.")}</Dialog.Description>{error ? <p role="alert" className="mt-4 text-xs text-destructive">{tr.error(error)}</p> : null}<div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={() => { setError(null); finish(); }}>{tr("Cancel")}</button><button className={primaryButtonClass} disabled={busy || !request} onClick={() => start(async () => { if (!request) return; const result = await saveEnabledCurrenciesAction([request.currency], true); if (result.ok) { setError(null); finish(true); router.refresh(); } else setError(result.message); })}>{busy ? tr("Enabling…") : tr("Enable")}</button></div></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
