"use client";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { conversionSourceCurrencies } from "../domain/conversion-currencies";
import { useState } from "react";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import type { CashPanelData } from "../application/get-cash-panel";
import { CashPanel } from "./cash-panel";
import { CashDialog } from "./add-menu";
import { CurrencyIcon } from "./asset-icon";
import { useCurrencySettings } from "./currency-settings-context";
import { secondaryButtonClass } from "./edit-dialogs";

export function ConversionHistory({ data }: { data: CashPanelData }) {
 const { formatCurrency } = useFormatters();

 const tr = useT();

  const [adding, setAdding] = useState(false), { enabled } = useCurrencySettings();
  const funded = conversionSourceCurrencies(enabled, data.balances);
  const rows = data.rows.filter(row => row.kind === "EXCHANGE" && row.id.endsWith(":out"));
  return <CashPanel data={data} embedded renderContent={actions => <div className="px-5 py-4"><div className="flex justify-end"><button className={secondaryButtonClass} disabled={enabled.length < 2 || !funded.length} title={enabled.length < 2 ? tr("Enable another currency in Settings first.") : !funded.length ? tr("No cash balance") : undefined} onClick={() => setAdding(true)}>{tr("Convert currency")}</button></div><div className="mt-3 overflow-x-auto"><table className="mobile-record-table transaction-record-table w-full min-w-[640px] text-left text-xs"><thead className="text-muted-foreground"><tr>{["Date","Sold","Bought","Fee","Notes","Actions"].map(label => <th key={label} className="px-3 py-3">{label === "Actions" ? <span className="sr-only">{tr("Actions")}</span> : tr(label)}</th>)}</tr></thead><tbody>{rows.map(row => { const edit = row.edit!; return <tr key={row.id} className="border-t border-border/60"><td className="px-3 py-3 font-mono">{row.day.split('-').reverse().join('/')}</td><td data-record-heading className="px-3 py-3"><span className="flex items-center gap-2"><CurrencyIcon compact flag currency={row.currency}/><span className="font-mono">{formatCurrency(Number(edit.amount),row.currency)}</span></span></td><td data-label={tr("Bought")} className="px-3 py-3"><span className="flex items-center gap-2"><CurrencyIcon compact flag currency={edit.toCurrency!}/><span className="font-mono">{formatCurrency(Number(edit.toAmount),edit.toCurrency!)}</span></span></td><td data-label={tr("Fee")} className="px-3 py-3 font-mono">{formatCurrency(Number(edit.fee ?? '0'),edit.feeCurrency ?? row.currency)}</td><td data-label={tr("Notes")} className="max-w-[180px] break-words px-3 py-3 text-muted-foreground">{row.note || "—"}</td><td data-record-actions className="px-3 py-3"><span className="flex justify-end"><button aria-label={tr("Edit conversion")} className="grid size-8 place-items-center rounded-lg hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" onClick={() => actions.onEdit(edit)}><PencilSimpleIcon size={14}/></button><button aria-label={tr("Delete conversion")} className="grid size-8 place-items-center rounded-lg text-destructive hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring" onClick={() => actions.onRemove(edit)}><TrashIcon size={14}/></button></span></td></tr>; })}{!rows.length ? <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">{tr("No currency conversions recorded.")}</td></tr> : null}</tbody></table></div>{adding ? <CashDialog conversion balances={data.balances} onClose={() => setAdding(false)}/> : null}</div>}/>;
}
