"use client";
import { useT } from "@/lib/i18n/provider";

import { useEffect, useState, useTransition } from "react";
import { editCashMovementAction, saveCashMovementAction } from "@/app/actions/cash";
import type { EditableCashMovement } from "../application/cash-editing";
import type { EditActionResult } from "@/app/actions/edit-month";
import { Picker } from "@/components/ui/picker";
import { DatePicker } from "@/components/ui/date-picker";
import { useCurrencySettings } from "./currency-settings-context";
import { cashDecimal, type CashCurrency } from "../domain/cash-ledger";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { Field, inputClass } from "./edit-dialogs";
import { FieldFeedbackProvider } from "./field-feedback";


export type CashMovementDraft = {kind: EditableCashMovement["kind"];currency:CashCurrency;date:string;amount:string;requestId:string;note:string;toCurrency?:CashCurrency;toAmount?:string;feeCurrency?:CashCurrency;fee?:string};
export type CashFormPreset = {date:string;amount?:string;toCurrency?:CashCurrency;toAmount?:string;minimum?:string};

function validAmount(value: string, allowZero = false) {
  try { const amount = cashDecimal(normalizeLocaleNumberInput(value) ?? ""); return allowZero ? amount.gte(0) : amount.gt(0); } catch { return false; }
}
export function CashMovementForm({ currency, formId, onSaved, onPendingChange, onValidationChange, edit, conversion = false, movementKind = "DEPOSIT", balances, preset, onPrepared }: {
  currency: CashCurrency; formId: string; onSaved: (result: EditActionResult) => void;
  onPendingChange: (pending: boolean) => void; onValidationChange: (issues: string[]) => void;
  preset?: CashFormPreset; onPrepared?: (data:CashMovementDraft) => Promise<EditActionResult>;
  balances?: {currency: CashCurrency; amount: string}[]; edit?: EditableCashMovement; conversion?: boolean; movementKind?: "DEPOSIT" | "WITHDRAWAL" | "TAX_FEE";
}) {
 const tr = useT();

  const { enabled } = useCurrencySettings();
  const codes = enabled.map(value => ({ value, label: value }));
  const [kind] = useState(edit?.kind ?? (conversion ? "EXCHANGE" : movementKind)), [date, setDate] = useState(edit?.date ?? preset?.date ?? new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState(edit?.amount ?? preset?.amount ?? ""), [received, setReceived] = useState(edit?.toAmount ?? preset?.toAmount ?? ""), [fee, setFee] = useState(edit?.fee ?? "");
  const [toCurrency, setToCurrency] = useState<CashCurrency>(edit?.toCurrency ?? preset?.toCurrency ?? (enabled.find(code => code !== currency) ?? currency)), [feeCurrency, setFeeCurrency] = useState(edit?.feeCurrency ?? currency);
  const [note, setNote] = useState(edit?.note ?? "");
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null), [pending, start] = useTransition();
  const exchange = kind === "EXCHANGE", today = preset?.date ?? new Date().toISOString().slice(0, 10);
  const amountLabel = exchange ? "Amount paid" : "Amount";
  const balance = balances?.find(row => row.currency === currency)?.amount;
  const withinBalance = edit || kind === "DEPOSIT" || balance === undefined || !validAmount(amount) || cashDecimal(normalizeLocaleNumberInput(amount)!).lte(cashDecimal(balance));
  const enoughFunding = !preset?.minimum || (exchange ? validAmount(received) && (!fee.trim() || validAmount(fee,true)) && cashDecimal(normalizeLocaleNumberInput(received)!).minus(feeCurrency === toCurrency && fee.trim() ? normalizeLocaleNumberInput(fee)! : "0").gte(preset.minimum) : validAmount(amount) && cashDecimal(normalizeLocaleNumberInput(amount)!).gte(preset.minimum));
  const fields = {
    [amountLabel]: { valid: validAmount(amount, kind === "COUPON") && Boolean(withinBalance) && (exchange || enoughFunding) },
    Date: { valid: /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date && date <= today },
    ...(exchange ? { "Receive currency": { valid: toCurrency !== currency && enabled.includes(toCurrency) }, "Amount received": { valid: validAmount(received) && enoughFunding }, ...(fee.trim() ? { Fee: { valid: validAmount(fee, true) } } : {}) } : {}),
  };
  const issues = Object.entries(fields).filter(([, state]) => !state.valid).map(([label]) => label), key = issues.join("|");
  useEffect(() => onValidationChange(key ? key.split("|") : []), [key, onValidationChange]);
  useEffect(() => onPendingChange(pending), [pending, onPendingChange]);
  return <FieldFeedbackProvider fields={fields}><form id={formId} className="space-y-4" onSubmit={event => {
    event.preventDefault(); if (issues.length || pending) return;
    setError(null);
    start(async () => {
      const data: CashMovementDraft = { kind, currency, date, amount: normalizeLocaleNumberInput(amount)!, requestId, note: note.trim(),
        ...(exchange ? { toCurrency, toAmount: normalizeLocaleNumberInput(received)!, feeCurrency, fee: fee.trim() ? normalizeLocaleNumberInput(fee)! : "0" } : {}) };
      const result = edit ? await editCashMovementAction({ ...data, id: edit.id, revision: edit.revision }) : onPrepared ? await onPrepared(data) : await saveCashMovementAction(data);
      if (result.ok) onSaved(result); else setError(result.message);
    });
  }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={`${amountLabel} (${currency})`}><input aria-label={tr("Cash amount")} className={inputClass} inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></Field>
      <Field label={tr("Date")}><DatePicker aria-label={tr("Cash date")} value={date} onChange={setDate} max={today} /></Field>
    </div>
    {exchange ? <>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={tr("Receive in")}>{edit || preset?.toCurrency ? <input className={inputClass} readOnly aria-label={tr("Receive currency")} value={toCurrency} /> : <Picker aria-label={tr("Receive currency")} value={toCurrency} onValueChange={value => setToCurrency(value as CashCurrency)} options={codes.filter(row => row.value !== currency)} />}</Field><Field label={tr("Amount received ({0})", {"0": String(toCurrency)})}><input aria-label={tr("Amount received")} className={inputClass} inputMode="decimal" value={received} placeholder="500.00" onChange={event => setReceived(event.target.value)} /></Field></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={tr("Fee")}><input aria-label={tr("Exchange fee")} className={inputClass} inputMode="decimal" value={fee} placeholder="0.00" onChange={event => setFee(event.target.value)} /></Field><Field label={tr("Fee currency")}><Picker aria-label={tr("Exchange fee currency")} value={feeCurrency} onValueChange={value => setFeeCurrency(value as CashCurrency)} options={codes} /></Field></div>
    </> : null}
    <Field label={tr("Notes")}><input aria-label={tr("Cash notes")} className={inputClass} value={note} maxLength={128} onChange={event => setNote(event.target.value)} /></Field>
    {preset?.minimum && !enoughFunding ? <p role="alert" className="text-xs text-destructive">{tr("Enter at least {0} {1} to complete this purchase.", {0: exchange ? toCurrency : currency,1:preset.minimum})}</p> : null}
    {!withinBalance ? <p role="alert" className="text-xs text-destructive">{tr("Amount exceeds available cash.")}</p> : null}
    {error ? <p role="alert" className="text-xs text-destructive">{tr.error(error)}</p> : null}
  </form></FieldFeedbackProvider>;
}
