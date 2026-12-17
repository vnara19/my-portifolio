"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { Picker } from "@/components/ui/picker";
import { DatePicker } from "@/components/ui/date-picker";
import { saveCashMovementAction, confirmCashReceiptAction } from "@/app/actions/cash";
import type { CashPanelData } from "../application/get-cash-panel";
import type { PendingCashReceipt } from "../application/cash-receipts";
import { CASH_CURRENCIES, type CashCurrency } from "../domain/cash-ledger";
import { formatCurrency, normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { CollapsibleSection } from "./collapsible-section";
import { backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

const codes = CASH_CURRENCIES.map(value => ({ value, label: value }));
const dateLabel = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day));
export function CashPanel({ data }: { data: CashPanelData }) {
  const router = useRouter(), [busy, start] = useTransition();
  const [open, setOpen] = useState(false), [receipt, setReceipt] = useState<PendingCashReceipt | null>(null);
  const [kind, setKind] = useState("DEPOSIT"), [currency, setCurrency] = useState<CashCurrency>("USD"), [toCurrency, setToCurrency] = useState<CashCurrency>("BRL");
  const [date, setDate] = useState(""), [amount, setAmount] = useState(""), [received, setReceived] = useState(""), [fee, setFee] = useState(""), [feeCurrency, setFeeCurrency] = useState<CashCurrency>("USD");
  const [filter, setFilter] = useState("all"), [error, setError] = useState<string | null>(null), [requestId, setRequestId] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const begin = (item: PendingCashReceipt | null) => {
    setReceipt(item); setDate(item?.scheduledOn ?? today); setCurrency(item?.currency ?? "USD"); setAmount(item?.expectedAmount ?? ""); setReceived(""); setFee(""); setError(null); setRequestId(crypto.randomUUID()); setOpen(true);
  };
  const save = () => start(async () => {
    setError(null);
    const value = normalizeLocaleNumberInput(amount);
    if (value === null || !date) { setError("Enter the amount and date."); return; }
    const result = receipt ? await confirmCashReceiptAction({ key: receipt.key, date, amount: value }) : await saveCashMovementAction({ kind, currency, date, amount: value, requestId, ...(kind === "EXCHANGE" ? { toCurrency, toAmount: normalizeLocaleNumberInput(received) ?? "", feeCurrency, fee: fee.trim() ? normalizeLocaleNumberInput(fee) ?? "" : "0" } : {}) });
    if (!result.ok) { setError(result.message); return; }
    setOpen(false); router.refresh();
  });
  const rows = data.rows.filter(row => filter === "all" || row.currency === filter);
  if (!data.available) return null;
  return <section aria-label="Cash" className="mt-6">
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border px-5 py-4">
      <h2 className="text-sm font-semibold">Cash</h2>
      {data.balances.length ? data.balances.map(balance => <div key={balance.currency} className="flex items-baseline gap-2"><span className="text-xs text-muted-foreground">{balance.currency}</span><span className="font-mono text-sm">{formatCurrency(Number(balance.amount), balance.currency)}</span></div>) : <span className="text-xs text-muted-foreground">No cash balance</span>}
      <button className={`${secondaryButtonClass} ml-auto`} onClick={() => begin(null)}>Add cash movement</button>
    </div>
    {data.pending.length > 0 ? <div className="mt-4 rounded-2xl border border-border p-5"><h3 className="mb-3 text-sm font-semibold">Pending receipts <span className="text-muted-foreground">({data.pending.length})</span></h3>
      <div className="divide-y divide-border">{data.pending.map(item => <div key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><div className="min-w-0 flex-1"><p className="text-xs font-medium">{item.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.kind === "COUPON" ? "Coupon" : "Redemption"} · {dateLabel(item.scheduledOn)}</p></div><span className="font-mono text-xs">{item.expectedAmount === null ? "—" : formatCurrency(Number(item.expectedAmount), item.currency)}</span><button className={secondaryButtonClass} onClick={() => begin(item)}>Confirm receipt</button></div>)}</div>
    </div> : null}
    <CollapsibleSection id="cash-transactions" title="Cash Transactions" summary={`${data.rows.length} movements`}>
      <div className="px-5 py-3"><Picker aria-label="Cash transaction currency" value={filter} onValueChange={setFilter} options={[{ value: "all", label: "All currencies" }, ...data.balances.map(row => ({ value: row.currency, label: row.currency }))]} /></div>
      <div className="overflow-x-auto"><table className="mobile-record-table w-full min-w-[600px] text-left text-xs"><thead className="text-muted-foreground"><tr className="border-y border-border"><th className="px-5 py-3">Date</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3 text-right">Amount</th><th className="px-5 py-3 text-right">Cash balance</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id} className="border-b border-border/50"><td className="px-5 py-3">{dateLabel(row.day)}</td><td data-label="Movement" className="px-4 py-3">{row.label}</td><td data-label="Amount" className="px-4 py-3 text-right font-mono">{formatCurrency(Number(row.amount), row.currency, true)}</td><td data-label="Cash balance" className="px-5 py-3 text-right font-mono">{formatCurrency(Number(row.balance), row.currency)}</td></tr>)}
        {!rows.length ? <tr><td colSpan={4} className="px-5 py-6 text-center text-muted-foreground">No cash transactions.</td></tr> : null}
      </tbody></table></div>
    </CollapsibleSection>
    <Dialog.Root open={open} onOpenChange={value => { if (!busy) setOpen(value); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}>
      <Dialog.Title className="text-base font-semibold">{receipt ? "Confirm receipt" : "Cash movement"}</Dialog.Title><Dialog.Description className="sr-only">{receipt ? "Confirm the actual amount received and payment date." : "Record a cash deposit, withdrawal or currency exchange."}</Dialog.Description>
      <div className="mt-5 grid gap-4">
        {receipt ? <p className="text-xs text-muted-foreground">{receipt.name} · {receipt.currency}</p> : <><label className="grid gap-1.5 text-xs">Movement<Picker aria-label="Cash movement type" value={kind} onValueChange={setKind} options={[{ value: "DEPOSIT", label: "Deposit" }, { value: "WITHDRAWAL", label: "Withdrawal" }, { value: "EXCHANGE", label: "Currency exchange" }]} /></label><label className="grid gap-1.5 text-xs">{kind === "EXCHANGE" ? "Pay from" : "Currency"}<Picker aria-label="Cash currency" value={currency} onValueChange={value => setCurrency(value as CashCurrency)} options={codes} /></label></>}
        <label className="grid gap-1.5 text-xs">{receipt ? "Received amount" : kind === "EXCHANGE" ? "Amount paid" : "Amount"}<input className={inputClass} aria-label={receipt ? "Received amount" : "Cash amount"} inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></label>
        <label className="grid gap-1.5 text-xs">{receipt ? "Received date" : "Date"}<DatePicker placeholder="dd/mm/yyyy" aria-label="Cash date" value={date} onChange={setDate} max={today} /></label>
        {!receipt && kind === "EXCHANGE" ? <><label className="grid gap-1.5 text-xs">Receive in<Picker aria-label="Receive currency" value={toCurrency} onValueChange={value => setToCurrency(value as CashCurrency)} options={codes.filter(row => row.value !== currency)} /></label><label className="grid gap-1.5 text-xs">Amount received<input className={inputClass} inputMode="decimal" value={received} placeholder="2,500.00" onChange={event => setReceived(event.target.value)} /></label><div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-xs">Fee (optional)<input className={inputClass} inputMode="decimal" value={fee} placeholder="0.00" onChange={event => setFee(event.target.value)} /></label><label className="grid gap-1.5 text-xs">Fee currency<Picker aria-label="Exchange fee currency" value={feeCurrency} onValueChange={value => setFeeCurrency(value as CashCurrency)} options={codes} /></label></div></> : null}
        {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      </div><div className="mt-6 flex justify-end gap-2"><Dialog.Close className={secondaryButtonClass} disabled={busy}>Cancel</Dialog.Close><button className={primaryButtonClass} disabled={busy || !date || !amount.trim()} onClick={save}>{busy ? "Saving…" : receipt ? "Confirm receipt" : "Save movement"}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
  </section>;
}
