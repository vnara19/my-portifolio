"use client";
import {CompactAssetName} from "./holding-identity";
import {displayMaturityDate} from "../presentation/position-display";
import {splitTerms} from '../domain/stock-split';
import { useFormatters } from "@/lib/i18n/formatters";
import { useT } from "@/lib/i18n/provider";

import { Dialog } from "@base-ui/react/dialog";
import { backdropClass, centeredPopupClass, secondaryButtonClass } from "./edit-dialogs";
import { usePositionMoney } from "./position-money-context";

import { isAutomaticAccrualNote } from "@/lib/transaction-notes";

import { englishLabel } from "@/lib/english-labels";

import { ArrowsDownUpIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";

import { cn } from "@/lib/utils";
import type { PositionTransactionView } from "@/modules/portfolio/application/get-position-history";
import { recordedByMonth, TRANSACTION_LABELS } from "@/modules/portfolio/domain/position-transactions";
import { formatDay } from "@/modules/portfolio/presentation/maturity";


import { CollapsibleSection } from "@/modules/portfolio/ui/collapsible-section";
import { SummaryMovementLabel } from "./summary-movement-label";
import { MovementBadge } from "./movement-badge";
import { AssetIcon } from "./asset-icon";

const QUANTITY = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 8 });

type KindFilter = "all" | PositionTransactionView["kind"];


const FILTERS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "CONTRIBUTION", label: "Contributions" },
  { key: "WITHDRAWAL", label: "Withdrawals" },
  { key: "OPENING", label: "Opening Balance" },
];


function isAutomaticIncome(entry: PositionTransactionView) {
  return Boolean(entry.automatic) || (entry.kind === "INCOME" && isAutomaticAccrualNote(entry.note));
}

function filterKey(entry: PositionTransactionView): KindFilter {
  return entry.kind;
}

function dayLabel(day: string) {
  return formatDay(new Date(`${day}T00:00:00.000Z`));
}


export function PositionTransactions({
  transactions,
  quoted,
  dollars,
  editableMonthId,
  editableAccountId,
  showAccountLabels = false,
  showAssets = false,
  removing,
  onEdit,
  onRemove,
  embedded = false,
}: {
  embedded?: boolean;
  transactions: PositionTransactionView[];
  editableAccountId: string | null;
  showAccountLabels?: boolean;
  showAssets?: boolean;
  quoted: boolean;
  dollars: boolean;

  editableMonthId: string | null;
  removing: boolean;
  onEdit: (entry: PositionTransactionView) => void;
  onRemove: (entry: PositionTransactionView) => void;
}) {
 const { monthLabel } = useFormatters();
 const tr = useT();

 const { formatBrl, formatPriceBrl } = usePositionMoney();

  const [toRemove, setToRemove] = useState<PositionTransactionView | null>(null);
  const [filter, setFilter] = useState<KindFilter>("all");
  const inPeriod = transactions.filter(entry => !isAutomaticIncome(entry));
  const showTradeDetails = quoted || inPeriod.some(entry => entry.fixedIncomePurchase);
  const kinds = new Set(inPeriod.map(filterKey));
  const shown = filter === "all" ? inPeriod : inPeriod.filter((entry) => filterKey(entry) === filter);

  return (
    <CollapsibleSection
      id="position-transactions"
      embedded={embedded}
      title={tr("Transactions")}
      summary={`${inPeriod.length} ${inPeriod.length === 1 ? "transaction" : "transactions"}`}
      icon={<ArrowsDownUpIcon aria-hidden="true" className="text-primary" size={16} weight="bold" />}
      testId="position-transactions-section"
    >
      <div className="px-5 pt-1 pb-5 sm:px-6">
      {inPeriod.length > 0 ? <RecordedTotals transactions={inPeriod} /> : null}

      {inPeriod.length > 0 ? (
        <div role="group" aria-label={tr("Transaction type")} className="mt-4 flex flex-wrap items-center gap-1.5">
          {FILTERS.filter((option) => option.key === "all" || kinds.has(option.key)).map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
                filter === option.key
                  ? "border-transparent bg-foreground text-background"
                  : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              {tr(englishLabel(option.label))}
              {option.key === "all" ? null : (
                <span className="ml-1.5 font-mono text-[10px] opacity-70">
                  {inPeriod.filter((entry) => filterKey(entry) === option.key).length}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : null}

      {shown.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-[11px] text-muted-foreground">{tr("No transactions recorded.")}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="pinned-data-table transaction-record-table w-full min-w-[560px] border-collapse text-left text-xs" data-testid="position-transactions">
            <thead>
              <tr className="text-[9px] font-semibold tracking-[0.13em] text-muted-foreground uppercase">
                <th className="py-2 pr-3">{tr("Asset")}</th>
                <th className="py-2 pr-3">{tr("Day")}</th>
                <th className="py-2 pr-3">{tr("Type")}</th>
                {showTradeDetails ? <th className="py-2 pr-3 text-right">{dollars ? tr("US$") : tr("Quantity")}</th> : null}
                {showTradeDetails ? <th className="py-2 pr-3 text-right">{showAssets ? tr("Price (USD)") : dollars ? tr("Exchange rate") : tr("Price")}</th> : null}
                <th className="py-2 pr-3 text-right">{showAssets ? tr("Value (USD)") : tr("Value")}</th>
                <th className="py-2" aria-label={tr("Actions")} />
              </tr>
            </thead>
            <tbody>
              {shown.map((entry) => {
                const negative = entry.kind === "WITHDRAWAL" || entry.amountBrl < 0;

                const editable =
                  !splitTerms(entry.note) && !isAutomaticIncome(entry) && (!entry.locked || Boolean(entry.bondPurchase)) && Boolean(entry.positionId) && editableMonthId !== null && (editableAccountId === null || entry.accountId === editableAccountId);

                return (
                  <tr key={entry.id} className="border-t border-border/60" data-transaction-kind={entry.kind} data-transaction-filter={filterKey(entry)}>
                    <td data-record-heading className="py-2.5 pr-3 text-foreground"><span className="flex w-[194px] items-center"><CompactAssetName name={entry.assetName??""} maturity={displayMaturityDate(entry.maturityDate)} mobileTicker={entry.ticker&&!entry.ticker.startsWith("TD:")&&entry.assetType!=="international-bond"?entry.ticker:null} leading={<><AssetIcon compact symbol={entry.ticker??entry.assetName??""} name={entry.assetName} assetType={entry.assetType} quoteSymbol={entry.quoteSymbol}/>{entry.ticker&&!entry.ticker.startsWith("TD:")&&entry.assetType!=="international-bond"?<span className="rounded bg-muted px-1 font-mono">{entry.ticker.replace(/\.(SAO|SA)$/i,"")}</span>:null}</>}/></span></td>
                    <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-muted-foreground">
                      {dayLabel(entry.occurredOn)}
                      <span className="ml-1.5 text-[10px] text-muted-foreground/70">{monthLabel(entry.month)}</span>
                    </td>

                    <td data-label={tr("Type")} className="py-2.5 pr-3">
                      <MovementBadge direction={entry.kind === "CONTRIBUTION" || (entry.kind === "INCOME" && entry.amountBrl >= 0) ? "in" : entry.kind === "WITHDRAWAL" ? "out" : "neutral"}>
                        {splitTerms(entry.note)?tr("Split"):entry.note?.startsWith("Dividend: ") ? tr("Dividend") : entry.kind === "CONTRIBUTION" ? tr("Buy") : entry.kind === "WITHDRAWAL" ? tr("Sell") : TRANSACTION_LABELS[entry.kind]}
                      </MovementBadge>
                      {entry.transferId ? (
                        <span className="ml-1.5 text-[10px] text-muted-foreground">{tr("internal transfer")}</span>
                      ) : null}
                      {showAccountLabels ? (
                        <p className="mt-1 text-[10px] text-muted-foreground">{entry.accountLabel}</p>
                      ) : null}
                    </td>
                    {showTradeDetails ? (
                      <td data-label={dollars ? "US$" : "Quantity"} className="py-2.5 pr-3 text-right font-mono">
                        {entry.fixedIncomePurchase ? entry.fixedIncomePurchase.quantity ? QUANTITY.format(Number(entry.fixedIncomePurchase.quantity)) : "—" : entry.quantity === 0 || (showAssets && !entry.quoteSymbol && entry.assetType !== "international-bond") ? "—" : QUANTITY.format(entry.bondPurchase?.faceValuePerBond ? entry.quantity / Number(entry.bondPurchase.faceValuePerBond) : entry.quantity)}
                      </td>
                    ) : null}
                    {showTradeDetails ? (
                      <td data-label={showAssets ? "Price (USD)" : dollars ? "Exchange rate" : "Price"} title={entry.bondPurchase ? "Cost per bond, including purchase interest and fees" : undefined} className="py-2.5 pr-3 text-right font-mono text-muted-foreground">
                        {entry.moneyUnavailable ? "—" : entry.bondPurchase?.faceValuePerBond && entry.quantity > 0 ? formatPriceBrl(entry.amountBrl / (entry.quantity / Number(entry.bondPurchase.faceValuePerBond))) : entry.fixedIncomePurchase?.quantity ? formatPriceBrl(entry.amountBrl / Number(entry.fixedIncomePurchase.quantity)) : entry.unitPriceBrl ? formatPriceBrl(entry.unitPriceBrl) : "—"}
                      </td>
                    ) : null}
                    <td data-label={showAssets ? "Value (USD)" : "Value"} className={cn("py-2.5 pr-3 text-right font-mono", negative ? "text-chart-down" : "text-foreground")}>
                      {negative ? "−" : ""}
                      {entry.moneyUnavailable ? "—" : formatBrl(Math.abs(entry.amountBrl))}
                    </td>
                    <td data-record-actions className="py-2.5 text-right">
                      {editable ? (
                        <span className="flex justify-end gap-0.5">
                          {entry.transferId ? null : (
                            <button
                              type="button"
                              aria-label={tr("Correct {0} on {1}", {"0": String(TRANSACTION_LABELS[entry.kind].toLocaleLowerCase("en-GB")), "1": String(dayLabel(entry.occurredOn))})}
                              disabled={removing}
                              onClick={() => onEdit(entry)}
                              className="grid size-7 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-white/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40"
                            >
                              <PencilSimpleIcon aria-hidden="true" size={14} weight="bold" className="text-foreground" />
                            </button>
                          )}
                          {!entry.locked || entry.bondPurchase ? <button
                            type="button"
                            aria-label={tr("Delete {0} on {1}", {"0": String(entry.transferId ? "liquidation" : TRANSACTION_LABELS[entry.kind].toLocaleLowerCase("en-GB")), "1": String(dayLabel(entry.occurredOn))})}
                            disabled={removing}
                            onClick={() => setToRemove(entry)}
                            className="grid size-7 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40"
                          >
                            <TrashIcon aria-hidden="true" size={14} className="text-destructive" />
                          </button> : null}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Dialog.Root open={toRemove !== null} onOpenChange={open=>{if(!open)setToRemove(null);}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}>
        <Dialog.Title className="text-base font-semibold">{tr("Delete Transaction?")}</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">{toRemove ? tr("{0} · {1}. {2} Use Edit to correct its values instead.", {"0": String(dayLabel(toRemove.occurredOn)), "1": String(toRemove.moneyUnavailable ? "Value unavailable" : formatBrl(toRemove.amountBrl)), "2": String(toRemove.bondPurchase ? "This removes this bond purchase and its holdings from every reporting month." : "This removes the recorded transaction and recalculates later holdings.")}) : ""}</Dialog.Description>
        <div className="mt-5 flex justify-end gap-2"><Dialog.Close className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close><button type="button" disabled={removing} className={`${secondaryButtonClass} border-destructive/40 text-destructive`} onClick={()=>{if(toRemove){onRemove(toRemove);setToRemove(null);}}}>{tr("Delete Transaction")}</button></div>
      </Dialog.Popup></Dialog.Portal></Dialog.Root>
      </div>
    </CollapsibleSection>
  );
}


export function RecordedTotals({ transactions, compact=false }: { transactions: PositionTransactionView[]; compact?:boolean }) {
 const tr = useT();

 const { formatBrl } = usePositionMoney();

  const totals = [...recordedByMonth(transactions).values()].reduce(
    (sum, month) => ({
      contributions: sum.contributions + month.contributionsBrl,
      withdrawals: sum.withdrawals + month.withdrawalsBrl,
      income: sum.income + month.incomeBrl,
      opening: sum.opening + month.openingBrl,
    }),
    { contributions: 0, withdrawals: 0, income: 0, opening: 0 },
  );
  const items = [
    { label: "Contributions", value: totals.contributions },
    { label: "Withdrawals", value: totals.withdrawals },
    ...(totals.opening > 0 ? [{ label: "Opening Balance", value: totals.opening }] : []),
  ];

  return (
    <dl className={cn(compact?"mt-0 grid w-full grid-cols-2 gap-2":"mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3")} data-testid="recorded-totals">
      {items.map((item) => (
        <div key={item.label} className={cn("rounded-xl border border-border/70 px-3 py-2",compact&&"min-w-0")}>
          <dt className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase"><SummaryMovementLabel kind={item.label==="Contributions"?"in":item.label==="Withdrawals"?"out":"neutral"}>{tr(englishLabel(item.label))}</SummaryMovementLabel></dt>
          <dd className="mt-0.5 font-mono text-xs text-foreground">{transactions.some(entry => entry.moneyUnavailable) ? "—" : formatBrl(item.value)}</dd>
        </div>
      ))}
    </dl>
  );
}
