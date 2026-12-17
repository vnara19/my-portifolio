"use client";
import { useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { Picker } from "@/components/ui/picker";
import { deleteCashMovementAction } from "@/app/actions/cash";
import type { CashPanelData } from "../application/get-cash-panel";
import type { EditableCashMovement } from "../application/cash-editing";
import { cashHistoryTotals } from "../domain/cash-history";
import { formatCurrency } from "../presentation/portfolio-format";
import { CollapsibleSection } from "./collapsible-section";
import { CashMovementForm } from "./cash-movement-form";
import { MovementBadge } from "./movement-badge";
import { AssetIcon, CurrencyIcon } from "./asset-icon";
import { backdropClass, centeredPopupClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

const dateLabel = (day: string) => day.split("-").reverse().join("/");
const actionClass = "grid size-8 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40";
export function CashBalances({ data }: { data: CashPanelData }) {
  if (!data.available) return null;
  return <section aria-label="Cash balances" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border px-5 py-4"><h2 className="text-sm font-semibold">Cash</h2>
    {data.balances.length ? data.balances.map(balance => <div key={balance.currency} className="flex items-baseline gap-2"><span className="text-xs text-muted-foreground">{balance.currency}</span><span className="font-mono text-sm">{formatCurrency(Number(balance.amount), balance.currency)}</span></div>) : <span className="text-xs text-muted-foreground">No cash balance</span>}
  </section>;
}
export type CashRowActions = { onEdit: (record: EditableCashMovement) => void; onRemove: (record: EditableCashMovement) => void };
export function CashPanel({ data, embedded = false, renderContent }: { data: CashPanelData; embedded?: boolean; renderContent?: (actions: CashRowActions) => ReactNode }) {
  const router = useRouter(), [busy, start] = useTransition(), formId = useId();
  const [filter, setFilter] = useState("all"), [edit, setEdit] = useState<EditableCashMovement | null>(null), [remove, setRemove] = useState<EditableCashMovement | null>(null);
  const [editing, setEditing] = useState(false), [issues, setIssues] = useState<string[]>([]), [error, setError] = useState<string | null>(null);
  const rows = data.rows.filter(row => filter === "all" || row.currency === filter);
  const totals = data.balances.filter(row => filter === "all" || row.currency === filter).map(({ currency }) => cashHistoryTotals(rows, currency));
  if (!data.available && !renderContent) return null;
  return <section aria-label={renderContent ? "All transactions" : "Cash history"} className={embedded ? undefined : "mt-6"}>
    <CollapsibleSection id="cash-transactions" title="Cash" summary={`${data.rows.length} movements`} embedded={embedded}>
      {renderContent ? renderContent({ onEdit: record => { setError(null); setIssues(["Review the movement"]); setEdit(record); }, onRemove: record => { setError(null); setRemove(record); } }) : <>
      <div className="px-5 py-3"><Picker aria-label="Cash transaction currency" value={filter} onValueChange={setFilter} options={[{ value: "all", label: "All currencies" }, ...data.balances.map(row => ({ value: row.currency, label: row.currency }))]} />
        <div className="mt-4 grid gap-2 sm:grid-cols-3">{totals.map(total => <dl key={total.currency} className="rounded-xl border border-border/70 px-3 py-2"><dt className="text-[10px] font-semibold text-muted-foreground">{total.currency}</dt><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs"><dt className="text-muted-foreground">Deposits</dt><dd className="font-mono">{formatCurrency(total.deposits.toNumber(), total.currency)}</dd></div><div className="mt-1 flex flex-wrap justify-between gap-2 text-xs"><dt className="text-muted-foreground">Withdrawals</dt><dd className="font-mono">{formatCurrency(total.withdrawals.toNumber(), total.currency)}</dd></div></dl>)}</div>
      </div>
      <div className="overflow-x-auto"><table className="mobile-record-table w-full min-w-[600px] text-left text-xs"><thead className="text-muted-foreground"><tr className="border-y border-border"><th className="px-5 py-3">Date</th><th className="px-4 py-3">Asset / Currency</th><th className="px-4 py-3">Movement</th><th title="Value of this movement in its native currency." className="px-4 py-3 text-right">Amount</th><th title="Balance in this currency immediately after the movement." className="px-5 py-3 text-right">Cash balance</th><th className="px-3 py-3">Notes</th><th className="px-3 py-3"><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id} className="border-b border-border/50"><td className="px-5 py-3 font-mono">{dateLabel(row.day)}</td><td data-record-heading className="px-4 py-3"><span className="flex items-center gap-2">{row.asset ? <AssetIcon compact symbol={row.asset.symbol} name={row.asset.name} assetType={row.asset.assetType} quoteSymbol={row.asset.quoteSymbol}/> : <CurrencyIcon compact currency={row.currency}/>}<span>{row.asset?.name ?? row.currency}</span></span></td><td data-label="Movement" className="px-4 py-3"><MovementBadge direction={row.kind === "EXCHANGE" ? "neutral" : Number(row.amount) >= 0 ? "in" : "out"}>{row.label}</MovementBadge></td><td data-label="Amount" className="px-4 py-3 text-right font-mono">{formatCurrency(Number(row.amount), row.currency, true)}</td><td data-label="Cash balance" className="px-5 py-3 text-right font-mono">{formatCurrency(Number(row.balance), row.currency)}</td><td data-label="Notes" className="max-w-[180px] break-words px-3 py-3 text-[11px] text-muted-foreground">{row.note || "—"}</td><td className="px-3 py-3">{row.edit ? <span className="flex justify-end gap-0.5"><button type="button" className={actionClass} aria-label={`Edit ${row.label.toLowerCase()} on ${dateLabel(row.day)}`} onClick={() => { setError(null); setIssues(["Review the movement"]); setEdit(row.edit); }}><PencilSimpleIcon size={14} weight="bold" aria-hidden="true" /></button><button type="button" className={`${actionClass} hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete ${row.label.toLowerCase()} on ${dateLabel(row.day)}`} onClick={() => { setError(null); setRemove(row.edit); }}><TrashIcon size={14} aria-hidden="true" /></button></span> : <span className="text-[10px] text-muted-foreground">Linked receipt</span>}</td></tr>)}
        {!rows.length ? <tr><td colSpan={6} className="px-5 py-6 text-center text-muted-foreground">No cash transactions.</td></tr> : null}
      </tbody></table></div>
      </>}
    </CollapsibleSection>
    <Dialog.Root open={edit !== null} onOpenChange={open => { if (!open && !editing) setEdit(null); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}><Dialog.Title className="text-base font-semibold">Edit cash movement</Dialog.Title><Dialog.Description className="sr-only">Correct the date and actual amount. Every historical cash balance is checked before saving.</Dialog.Description>
      {edit ? <div className="mt-5"><CashMovementForm key={`${edit.id}:${edit.revision}`} edit={edit} currency={edit.currency} formId={formId} onSaved={() => { setEdit(null); router.refresh(); }} onPendingChange={setEditing} onValidationChange={setIssues} /></div> : null}
      <div className="mt-6 flex justify-end gap-2"><Dialog.Close disabled={editing} className={secondaryButtonClass}>Cancel</Dialog.Close><button form={formId} type="submit" disabled={editing || issues.length > 0} className={primaryButtonClass}>{editing ? "Saving…" : "Save"}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={remove !== null} onOpenChange={open => { if (!open && !busy) setRemove(null); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">Delete cash movement?</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">{remove ? `${dateLabel(remove.date)} · ${formatCurrency(Number(remove.amount), remove.currency)}. ` : ""}This is only allowed if every dated cash balance remains sufficient for your investments.</Dialog.Description>
      {error ? <p role="alert" className="mt-4 text-xs text-destructive">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-2"><Dialog.Close disabled={busy} className={secondaryButtonClass}>Cancel</Dialog.Close><button disabled={busy} className={`${secondaryButtonClass} border-destructive/40 text-destructive`} onClick={() => { if (!remove) return; start(async () => { const result = await deleteCashMovementAction({ id: remove.id, revision: remove.revision }); if (result.ok) { setRemove(null); router.refresh(); } else setError(result.message); }); }}>{busy ? "Deleting…" : "Delete"}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
  </section>;
}
