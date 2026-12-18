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


function validAmount(value: string, allowZero = false) {
  try { const amount = cashDecimal(normalizeLocaleNumberInput(value) ?? ""); return allowZero ? amount.gte(0) : amount.gt(0); } catch { return false; }
}
export function CashMovementForm({ currency, formId, onSaved, onPendingChange, onValidationChange, edit, conversion = false }: {
  currency: CashCurrency; formId: string; onSaved: (result: EditActionResult) => void;
  onPendingChange: (pending: boolean) => void; onValidationChange: (issues: string[]) => void;
  edit?: EditableCashMovement; conversion?: boolean;
}) {
 const tr = useT();

  const { enabled } = useCurrencySettings();
  const codes = enabled.map(value => ({ value, label: value }));
  const [kind, setKind] = useState(edit?.kind ?? (conversion ? "EXCHANGE" : "DEPOSIT")), [date, setDate] = useState(edit?.date ?? new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState(edit?.amount ?? ""), [received, setReceived] = useState(edit?.toAmount ?? ""), [fee, setFee] = useState(edit?.fee ?? "");
  const [toCurrency, setToCurrency] = useState<CashCurrency>(edit?.toCurrency ?? (enabled.find(code => code !== currency) ?? currency)), [feeCurrency, setFeeCurrency] = useState(edit?.feeCurrency ?? currency);
  const [note, setNote] = useState(edit?.note ?? "");
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null), [pending, start] = useTransition();
  const exchange = kind === "EXCHANGE", today = new Date().toISOString().slice(0, 10);
  const amountLabel = exchange ? "Amount paid" : "Amount";
  const fields = {
    [amountLabel]: { valid: validAmount(amount) },
    Date: { valid: /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date && date <= today },
    ...(exchange ? { "Receive currency": { valid: toCurrency !== currency && enabled.includes(toCurrency) }, "Amount received": { valid: validAmount(received) }, ...(fee.trim() ? { Fee: { valid: validAmount(fee, true) } } : {}) } : {}),
  };
  const issues = Object.entries(fields).filter(([, state]) => !state.valid).map(([label]) => label), key = issues.join("|");
  useEffect(() => onValidationChange(key ? key.split("|") : []), [key, onValidationChange]);
  useEffect(() => onPendingChange(pending), [pending, onPendingChange]);
  return <FieldFeedbackProvider fields={fields}><form id={formId} className="space-y-4" onSubmit={event => {
    event.preventDefault(); if (issues.length || pending) return;
    setError(null);
    start(async () => {
      const data = { kind, currency, date, amount: normalizeLocaleNumberInput(amount)!, requestId, ...(!exchange ? { note: note.trim() } : edit?.note !== undefined ? { note: edit.note } : {}),
        ...(exchange ? { toCurrency, toAmount: normalizeLocaleNumberInput(received)!, feeCurrency, fee: fee.trim() ? normalizeLocaleNumberInput(fee)! : "0" } : {}) };
      const result = edit ? await editCashMovementAction({ ...data, id: edit.id, revision: edit.revision }) : await saveCashMovementAction(data);
      if (result.ok) onSaved(result); else setError(result.message);
    });
  }}>
    {edit || conversion ? <p className="text-xs text-muted-foreground">{kind === "DEPOSIT" ? tr("Deposit") : kind === "WITHDRAWAL" ? tr("Withdrawal") : tr("Currency exchange")} · {currency}</p> : <Field label={tr("Movement")}><Picker aria-label={tr("Cash movement type")} value={kind} onValueChange={value => setKind(value as typeof kind)} options={[{ value: "DEPOSIT", label: "Deposit" }, { value: "WITHDRAWAL", label: "Withdrawal" }]} /></Field>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={`${amountLabel} (${currency})`}><input aria-label={tr("Cash amount")} className={inputClass} inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></Field>
      <Field label={tr("Date")}><DatePicker aria-label={tr("Cash date")} value={date} onChange={setDate} max={today} /></Field>
    </div>
    {exchange ? <>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={tr("Receive in")}>{edit ? <input className={inputClass} readOnly aria-label={tr("Receive currency")} value={toCurrency} /> : <Picker aria-label={tr("Receive currency")} value={toCurrency} onValueChange={value => setToCurrency(value as CashCurrency)} options={codes.filter(row => row.value !== currency)} />}</Field><Field label={tr("Amount received ({0})", {"0": String(toCurrency)})}><input aria-label={tr("Amount received")} className={inputClass} inputMode="decimal" value={received} placeholder="500.00" onChange={event => setReceived(event.target.value)} /></Field></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label={tr("Fee (optional)")}><input aria-label={tr("Exchange fee")} className={inputClass} inputMode="decimal" value={fee} placeholder="0.00" onChange={event => setFee(event.target.value)} /></Field><Field label={tr("Fee currency")}><Picker aria-label={tr("Exchange fee currency")} value={feeCurrency} onValueChange={value => setFeeCurrency(value as CashCurrency)} options={codes} /></Field></div>
    </> : null}
    {!exchange ? <Field label={tr("Notes (optional)")}><input aria-label={tr("Cash notes")} className={inputClass} value={note} maxLength={128} placeholder="BTC" onChange={event => setNote(event.target.value)} /></Field> : null}
    {error ? <p role="alert" className="text-xs text-destructive">{tr.error(error)}</p> : null}
  </form></FieldFeedbackProvider>;
}
