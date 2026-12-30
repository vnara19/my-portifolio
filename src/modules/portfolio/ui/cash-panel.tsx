"use client";
import {FitSingleLine} from "@/components/product/fit-single-line";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import {useCurrencySettings} from "./currency-settings-context";
import {CASH_CURRENCIES} from "../domain/cash-ledger";
import { useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { Picker } from "@/components/ui/picker";
import { deleteCashMovementAction } from "@/app/actions/cash";
import type { CashPanelData } from "../application/get-cash-panel";
import type { EditableCashMovement } from "../application/cash-editing";
import { cashHistoryTotals } from "../domain/cash-history";

import { CollapsibleSection } from "./collapsible-section";
import { CashMovementForm } from "./cash-movement-form";
import { MovementBadge } from "./movement-badge";
import { AssetIcon, CurrencyIcon } from "./asset-icon";
import { backdropClass, centeredPopupClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

const dateLabel = (day: string) => day.split("-").reverse().join("/");
const actionClass = "grid size-8 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40";
export function CashBalances({ data }: { data: CashPanelData }) {
 const {enabled}=useCurrencySettings();
 const { formatCurrency } = useFormatters();

 const tr = useT();

  if (!data.available) return null;
  return <section aria-label={tr("Cash balances")} className="cash-mobile-summary mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-border px-4 py-3"><FitSingleLine maxSize={14} gap={1.3} className="cash-summary-line w-full text-sm"><span role="heading" aria-level={2} className="font-semibold">{tr("Cash")}</span>
    {CASH_CURRENCIES.filter(code=>enabled.includes(code)).map(currency=>data.balances.find(balance=>balance.currency===currency)??{currency,amount:"0"}).map(balance => <span key={balance.currency} className="font-mono">{formatCurrency(Number(balance.amount), balance.currency)}</span>)}
  </FitSingleLine></section>;
}
export type CashRowActions = { onEdit: (record: EditableCashMovement) => void; onRemove: (record: EditableCashMovement) => void };
export function CashPanel({ data, embedded = false, renderContent }: { data: CashPanelData; embedded?: boolean; renderContent?: (actions: CashRowActions) => ReactNode }) {
 const { formatCurrency } = useFormatters();

 const tr = useT();

  const router = useRouter(), [busy, start] = useTransition(), formId = useId();
  const [filter, setFilter] = useState("all"), [edit, setEdit] = useState<EditableCashMovement | null>(null), [remove, setRemove] = useState<EditableCashMovement | null>(null);
  const [editing, setEditing] = useState(false), [issues, setIssues] = useState<string[]>([]), [error, setError] = useState<string | null>(null);
  const rows = data.rows.filter(row => filter === "all" || row.currency === filter);
  const totals = data.balances.filter(row => filter === "all" || row.currency === filter).map(({ currency }) => cashHistoryTotals(rows, currency));
  if (!data.available && !renderContent) return null;
  return <section aria-label={renderContent ? tr("All transactions") : tr("Cash history")} className={embedded ? undefined : "mt-6"}>
    <CollapsibleSection id="cash-transactions" title={tr("Cash")} summary={tr("{0} movements", {"0": String(data.rows.length)})} embedded={embedded}>
      {renderContent ? renderContent({ onEdit: record => { setError(null); setIssues(["Review the movement"]); setEdit(record); }, onRemove: record => { setError(null); setRemove(record); } }) : <>
      <div className="px-5 py-3"><Picker aria-label={tr("Cash transaction currency")} value={filter} onValueChange={setFilter} options={[{ value: "all", label: "All currencies" }, ...data.balances.map(row => ({ value: row.currency, label: row.currency }))]} />
        <div className="mt-4 grid gap-2 sm:grid-cols-3">{totals.map(total => <dl key={total.currency} className="rounded-xl border border-border/70 px-3 py-2"><dt className="text-[10px] font-semibold text-muted-foreground">{total.currency}</dt><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs"><dt className="text-muted-foreground">{tr("Deposits")}</dt><dd className="font-mono">{formatCurrency(total.deposits.toNumber(), total.currency)}</dd></div><div className="mt-1 flex flex-wrap justify-between gap-2 text-xs"><dt className="text-muted-foreground">{tr("Withdrawals")}</dt><dd className="font-mono">{formatCurrency(total.withdrawals.toNumber(), total.currency)}</dd></div></dl>)}</div>
      </div>
      <div className="overflow-x-auto"><table className="mobile-record-table transaction-record-table w-full min-w-[600px] text-left text-xs"><thead className="text-muted-foreground"><tr className="border-y border-border"><th className="px-5 py-3">{tr("Date")}</th><th className="px-4 py-3">{tr("Asset / Currency")}</th><th className="px-4 py-3">{tr("Movement")}</th><th title={tr("Value of this movement in its native currency.")} className="px-4 py-3 text-right">{tr("Amount")}</th><th title={tr("Balance in this currency immediately after the movement.")} className="px-5 py-3 text-right">{tr("Cash balance")}</th><th className="px-3 py-3">{tr("Notes")}</th><th className="px-3 py-3"><span className="sr-only">{tr("Actions")}</span></th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id} className="border-b border-border/50"><td className="px-5 py-3 font-mono">{dateLabel(row.day)}</td><td data-record-heading className="px-4 py-3"><span className="flex items-center gap-2">{row.asset ? <AssetIcon compact symbol={row.asset.symbol} name={row.asset.name} assetType={row.asset.assetType} quoteSymbol={row.asset.quoteSymbol}/> : <CurrencyIcon compact flag currency={row.currency}/>}<span>{row.asset?.name ?? row.currency}</span></span></td><td data-label={tr("Movement")} className="px-4 py-3"><MovementBadge direction={row.kind === "EXCHANGE" ? "neutral" : Number(row.amount) >= 0 ? "in" : "out"}>{row.label}</MovementBadge></td><td data-label={tr("Amount")} className="px-4 py-3 text-right font-mono">{formatCurrency(Number(row.amount), row.currency, true)}</td><td data-label={tr("Cash balance")} className="px-5 py-3 text-right font-mono">{formatCurrency(Number(row.balance), row.currency)}</td><td data-label={tr("Notes")} className="max-w-[180px] break-words px-3 py-3 text-[11px] text-muted-foreground">{row.note || "—"}</td><td data-record-actions className="px-3 py-3">{row.edit ? <span className="flex justify-end gap-0.5"><button type="button" className={actionClass} aria-label={tr("Edit {0} on {1}", {"0": String(tr(row.label)), "1": String(dateLabel(row.day))})} onClick={() => { setError(null); setIssues(["Review the movement"]); setEdit(row.edit); }}><PencilSimpleIcon size={14} weight="bold" aria-hidden="true" className="text-foreground" /></button><button type="button" className={`${actionClass} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={tr("Delete {0} on {1}", {"0": String(tr(row.label)), "1": String(dateLabel(row.day))})} onClick={() => { setError(null); setRemove(row.edit); }}><TrashIcon size={14} aria-hidden="true" className="text-destructive" /></button></span> : <span className="text-[10px] text-muted-foreground">{tr("Linked receipt")}</span>}</td></tr>)}
        {!rows.length ? <tr><td colSpan={6} className="px-5 py-6 text-center text-muted-foreground">{tr("No cash transactions.")}</td></tr> : null}
      </tbody></table></div>
      </>}
    </CollapsibleSection>
    <Dialog.Root open={edit !== null} onOpenChange={open => { if (!open && !editing) setEdit(null); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}><Dialog.Title className="text-base font-semibold">{tr("Edit cash movement")}</Dialog.Title><Dialog.Description className="sr-only">{tr("Correct the date and actual amount. Every historical cash balance is checked before saving.")}</Dialog.Description>
      {edit ? <div className="mt-5"><CashMovementForm key={`${edit.id}:${edit.revision}`} edit={edit} currency={edit.currency} formId={formId} onSaved={() => { setEdit(null); router.refresh(); }} onPendingChange={setEditing} onValidationChange={setIssues} /></div> : null}
      <div className="mt-6 flex justify-end gap-2"><Dialog.Close disabled={editing} className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close><button form={formId} type="submit" disabled={editing || issues.length > 0} className={primaryButtonClass}>{editing ? tr("Saving…") : tr("Save")}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={remove !== null} onOpenChange={open => { if (!open && !busy) setRemove(null); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass} /><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr("Delete cash movement?")}</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">{remove ? `${dateLabel(remove.date)} · ${formatCurrency(Number(remove.amount), remove.currency)}. ` : ""}{tr("This is only allowed if every dated cash balance remains sufficient for your investments.")}</Dialog.Description>
      {error ? <p role="alert" className="mt-4 text-xs text-destructive">{tr.error(error)}</p> : null}
      <div className="mt-6 flex justify-end gap-2"><Dialog.Close disabled={busy} className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close><button disabled={busy} className={`${secondaryButtonClass} border-destructive/40 text-destructive`} onClick={() => { if (!remove) return; start(async () => { const result = await deleteCashMovementAction({ id: remove.id, revision: remove.revision }); if (result.ok) { setRemove(null); router.refresh(); } else setError(result.message); }); }}>{busy ? tr("Deleting…") : tr("Delete")}</button></div>
    </Dialog.Popup></Dialog.Portal></Dialog.Root>
  </section>;
}
