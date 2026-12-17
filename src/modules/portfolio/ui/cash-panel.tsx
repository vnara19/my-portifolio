"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { Picker } from "@/components/ui/picker";
import { DatePicker } from "@/components/ui/date-picker";
import { confirmCashReceiptAction } from "@/app/actions/cash";
import type { CashPanelData } from "../application/get-cash-panel";
import type { PendingCashReceipt } from "../application/cash-receipts";
import { formatCurrency, normalizeLocaleNumberInput } from "../presentation/portfolio-format";
import { CollapsibleSection } from "./collapsible-section";
import { backdropClass, centeredPopupClass, inputClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

const dateLabel = (day: string) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day));
export function CashPanel({ data }: { data: CashPanelData }) {
  const router = useRouter(), [busy, start] = useTransition();
  const [open, setOpen] = useState(false), [receipt, setReceipt] = useState<PendingCashReceipt | null>(null);
  const [date, setDate] = useState(""), [amount, setAmount] = useState("");
  const [filter, setFilter] = useState("all"), [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const begin = (item: PendingCashReceipt) => {
    setReceipt(item); setDate(item.scheduledOn); setAmount(item.expectedAmount ?? ""); setError(null); setOpen(true);
  };
  const save = () => start(async () => {
    setError(null);
    const value = normalizeLocaleNumberInput(amount);
    if (!receipt || value === null || !date) { setError("Enter the amount and date."); return; }
    const result = await confirmCashReceiptAction({ key: receipt.key, date, amount: value });
    if (!result.ok) { setError(result.message); return; }
    setOpen(false); router.refresh();
  });
  const rows = data.rows.filter(row => filter === "all" || row.currency === filter);
  if (!data.available) return null;
  return <section aria-label="Cash" className="mt-6">
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border px-5 py-4">
      <h2 className="text-sm font-semibold">Cash</h2>
      {data.balances.length ? data.balances.map(balance => <div key={balance.currency} className="flex items-baseline gap-2"><span className="text-xs text-muted-foreground">{balance.currency}</span><span className="font-mono text-sm">{formatCurrency(Number(balance.amount), balance.currency)}</span></div>) : <span className="text-xs text-muted-foreground">No cash balance</span>}
    </div>
    {data.pending.length > 0 ? <div className="mt-4 rounded-2xl border border-border p-5"><h3 className="mb-3 text-sm font-semibold">Pending receipts <span className="text-muted-foreground">({data.pending.length})</span></h3>
      <div className="divide-y divide-border">{data.pending.map(item => <div key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><div className="min-w-0 flex-1"><p className="text-xs font-medium">{item.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.kind === "COUPON" ? "Coupon" : "Redemption"} · {dateLabel(item.scheduledOn)}</p></div><span className="font-mono text-xs">{item.expectedAmount === null ? "—" : formatCurrency(Number(item.expectedAmount), item.currency)}</span><button className={secondaryButtonClass} onClick={() => begin(item)}>Confirm receipt</button></div>)}</div>
    </div> : null}
    <CollapsibleSection id="cash-transactions" title="Cash" summary={`${data.rows.length} movements`}>
      <div className="px-5 py-3"><Picker aria-label="Cash transaction currency" value={filter} onValueChange={setFilter} options={[{ value: "all", label: "All currencies" }, ...data.balances.map(row => ({ value: row.currency, label: row.currency }))]} /></div>
      <div className="overflow-x-auto"><table className="mobile-record-table w-full min-w-[600px] text-left text-xs"><thead className="text-muted-foreground"><tr className="border-y border-border"><th className="px-5 py-3">Date</th><th className="px-4 py-3">Movement</th><th className="px-4 py-3 text-right">Amount</th><th className="px-5 py-3 text-right">Cash balance</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id} className="border-b border-border/50"><td className="px-5 py-3">{dateLabel(row.day)}</td><td data-label="Movement" className="px-4 py-3">{row.label}</td><td data-label="Amount" className="px-4 py-3 text-right font-mono">{formatCurrency(Number(row.amount), row.currency, true)}</td><td data-label="Cash balance" className="px-5 py-3 text-right font-mono">{formatCurrency(Number(row.balance), row.currency)}</td></tr>)}
        {!rows.length ? <tr><td colSpan={4} className="px-5 py-6 text-center text-muted-foreground">No cash transactions.</td></tr> : null}
      </tbody></table></div>
    </CollapsibleSection>
    <Dialog.Root open={open} onOpenChange={value => { if (!busy) setOpen(value); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}>
      <Dialog.Title className="text-base font-semibold">Confirm receipt</Dialog.Title><Dialog.Description className="sr-only">Confirm the actual amount received and payment date.</Dialog.Description>
      <div className="mt-5 grid gap-4">
        {receipt ? <p className="text-xs text-muted-foreground">{receipt.name} · {receipt.currency}</p> : null}
        <label className="grid gap-1.5 text-xs">Received amount<input className={inputClass} aria-label="Received amount" inputMode="decimal" value={amount} placeholder="500.00" onChange={event => setAmount(event.target.value)} /></label>
        <label className="grid gap-1.5 text-xs">Received date<DatePicker placeholder="dd/mm/yyyy" aria-label="Cash date" value={date} onChange={setDate} max={today} /></label>
        {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      </div><div className="mt-6 flex justify-end gap-2"><Dialog.Close className={secondaryButtonClass} disabled={busy}>Cancel</Dialog.Close><button className={primaryButtonClass} disabled={busy || !date || !amount.trim()} onClick={save}>{busy ? "Saving…" : "Confirm receipt"}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
  </section>;
}
