"use client";
import {incomeReceivedTotal} from "../domain/dividends";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@base-ui/react/dialog";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { Picker } from "@/components/ui/picker";
import { deleteDividendAction } from "@/app/actions/cash";
import type { DividendAsset, EditableDividend } from "../domain/dividends";
import { dividendIncomeTotal } from "../domain/dividends";
import type { CashRow } from "../application/get-cash-panel";
import { SummaryMovementLabel } from "./summary-movement-label";
import { AssetIcon } from "./asset-icon";
import { DividendDialog } from "./dividend-dialog";
import { useReportingCurrency } from "./reporting-currency-context";

import { backdropClass, centeredPopupClass, secondaryButtonClass } from "./edit-dialogs";
export type DividendRowActions = { onEdit: (record: EditableDividend) => void; onRemove: (record: EditableDividend) => void };
const iconClass = "grid size-8 place-items-center rounded-md text-muted-foreground outline-none hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50";
export function DividendActionButtons({ record, actions }: { record: EditableDividend; actions: DividendRowActions }) {
 const tr = useT();

  return <span className="flex justify-end"><button aria-label={tr("Edit dividend")} className={iconClass} onClick={() => actions.onEdit(record)}><PencilSimpleIcon size={14} weight="bold" aria-hidden="true" className="text-foreground"/></button><button aria-label={tr("Delete dividend")} className={`${iconClass} text-destructive hover:text-destructive`} onClick={() => actions.onRemove(record)}><TrashIcon size={14} aria-hidden="true" className="text-destructive"/></button></span>;
}
export function DividendTotal({ rows, stretch=false,labelCurrency=true,includeCoupons=false }: { rows: CashRow[]; stretch?:boolean;labelCurrency?:boolean;includeCoupons?:boolean }) {
 const { formatCurrency } = useFormatters();

 const tr = useT();

  const currency = useReportingCurrency(), total = (includeCoupons?incomeReceivedTotal:dividendIncomeTotal)(rows.map(row => row.payment), new Date().toISOString().slice(0, 10), currency);
  return <dl className={`${stretch?"w-full min-w-0":"w-fit max-w-full"} rounded-xl border border-border/70 px-3 py-2`}><dt className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground"><SummaryMovementLabel kind="dividend">{includeCoupons?tr("Total Income"):labelCurrency?`${tr("Total dividends ·")} ${currency}`:tr("Total Dividends")}</SummaryMovementLabel></dt><dd className="mt-0.5 font-mono text-xs">{total === null ? "—" : formatCurrency(total, currency)}</dd></dl>;
}
export function DividendHistory({ rows, assets, renderContent }: { rows: CashRow[]; assets: DividendAsset[]; renderContent?: (actions: DividendRowActions) => ReactNode }) {
 const { formatCurrency } = useFormatters();

 const tr = useT();

  const router = useRouter(), [busy, start] = useTransition();
  const [edit, setEdit] = useState<EditableDividend | null>(null), [remove, setRemove] = useState<EditableDividend | null>(null), [error, setError] = useState<string | null>(null), [currency, setCurrency] = useState("all");
  const actions: DividendRowActions = { onEdit: setEdit, onRemove: record => { setError(null); setRemove(record); } };
  const shown = rows.filter(row => currency === "all" || row.currency === currency);
  return <>{renderContent ? renderContent(actions) : <div className="px-5 py-4"><Picker aria-label={tr("Dividend currency filter")} value={currency} onValueChange={setCurrency} options={[{ value: "all", label: "All currencies" }, ...[...new Set(rows.map(row => row.currency))].map(value => ({ value, label: value }))]}/><div className="mt-4"><DividendTotal rows={shown}/></div><div className="mt-4 overflow-x-auto"><table className="mobile-record-table transaction-record-table w-full min-w-[640px] text-left text-xs"><thead className="text-muted-foreground"><tr><th className="py-3 pr-3">{tr("Date")}</th><th className="py-3 pr-3">{tr("Asset")}</th><th className="py-3 pr-3 text-right">{tr("Net dividend")}</th><th className="py-3 pr-3 text-right">{tr("Cash balance")}</th><th><span className="sr-only">{tr("Actions")}</span></th></tr></thead><tbody>{shown.map(row => <tr key={row.id} className="border-t border-border/60"><td className="py-3 pr-3 font-mono">{row.day.split("-").reverse().join("/")}</td><td data-record-heading className="py-3 pr-3"><span className="flex items-center gap-2"><AssetIcon compact symbol={row.asset?.symbol ?? ""} name={row.asset?.name} assetType={row.asset?.assetType} quoteSymbol={row.asset?.quoteSymbol}/>{row.asset?.name}</span></td><td data-label={tr("Net dividend")} className="py-3 pr-3 text-right font-mono">{formatCurrency(Number(row.amount), row.currency)}</td><td data-label={tr("Cash balance")} className="py-3 pr-3 text-right font-mono">{formatCurrency(Number(row.balance), row.currency)}</td><td data-record-actions>{row.dividend ? <DividendActionButtons record={row.dividend} actions={actions}/> : null}</td></tr>)}{!shown.length ? <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">{tr("No dividends recorded.")}</td></tr> : null}</tbody></table></div></div>}
    {edit ? <DividendDialog assets={assets} edit={edit} onClose={() => setEdit(null)}/> : null}
    <Dialog.Root open={remove !== null} onOpenChange={open => { if (!open && !busy) setRemove(null); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr("Delete dividend?")}</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">{tr("This removes the dividend income and its cash credit together. It cannot leave a historical cash deficit.")}</Dialog.Description>{error ? <p role="alert" className="mt-4 text-xs text-destructive">{tr.error(error)}</p> : null}<div className="mt-6 flex justify-end gap-2"><Dialog.Close disabled={busy} className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close><button disabled={busy} className={`${secondaryButtonClass} text-destructive`} onClick={() => { if (remove) start(async () => { const result = await deleteDividendAction({ id: remove.id, revision: remove.revision }); if (result.ok) { setRemove(null); router.refresh(); } else setError(result.message); }); }}>{busy ? tr("Deleting…") : tr("Delete")}</button></div></Dialog.Popup></Dialog.Portal></Dialog.Root>
  </>;
}
