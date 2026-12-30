"use client";
import {PensionDialog} from './pension-dialog';
import {ArmchairIcon} from '@phosphor-icons/react/dist/ssr';
import {StockSplitDialog} from './stock-split-dialog';
import {splitEligible} from '../domain/stock-split';
import { useT } from "@/lib/i18n/provider";

import type { EditActionResult } from "@/app/actions/edit-month";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowsLeftRightIcon, ArrowsSplitIcon, UploadSimpleIcon, MoneyWavyIcon, CurrencyDollarIcon, CaretRightIcon, PlusIcon, ReceiptIcon } from "@phosphor-icons/react/dist/ssr";
import { Picker } from "@/components/ui/picker";
import { useCurrencySettings } from "./currency-settings-context";
import { conversionSourceCurrencies } from "../domain/conversion-currencies";
import { type CashCurrency } from "../domain/cash-ledger";
import type { DividendAsset } from "../domain/dividends";
import { CashBalanceSummary } from "./cash-balance-summary";
import { type CashFormPreset, type CashMovementDraft, CashMovementForm } from "./cash-movement-form";
import { DividendDialog } from "./dividend-dialog";
import { Field, backdropClass, centeredPopupClass, headerPrimaryButtonClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";
export function AddMenu({ onTrade, assets, disabled = false, balances }: { onTrade: () => void; assets: DividendAsset[]; disabled?: boolean; balances?: {currency:CashCurrency;amount:string}[] }) {
 const tr = useT();

  const { enabled } = useCurrencySettings();
  const funded = conversionSourceCurrencies(enabled, balances ?? []);
  const [split,setSplit]=useState(false),[pension,setPension]=useState<"contribution"|"create"|"valuation"|"withdrawal"|"fee"|null>(null);
  const [cash, setCash] = useState<"DEPOSIT" | "WITHDRAWAL" | "TAX_FEE" | null>(null), [dividend, setDividend] = useState(false), [conversion, setConversion] = useState(false);
  const item = "flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-xs outline-none data-highlighted:bg-primary/10 data-highlighted:text-primary data-disabled:pointer-events-none data-disabled:opacity-40";
  return <><Menu.Root><Menu.Trigger disabled={disabled} className={headerPrimaryButtonClass}><PlusIcon size={14} weight="bold" aria-hidden="true"/>{tr("Add")}</Menu.Trigger><Menu.Portal><Menu.Positioner align="end" sideOffset={8} className="z-50"><Menu.Popup className="w-44 rounded-2xl border border-border bg-card p-2 shadow-xl outline-none"><Menu.Item className={item} onClick={onTrade}><ReceiptIcon size={16} aria-hidden="true"/>{tr("Trade")}</Menu.Item><Menu.Item className={item} disabled={!assets.some(a=>splitEligible(a.assetType))} onClick={()=>setSplit(true)}><ArrowsSplitIcon size={16} aria-hidden/>{tr("Split")}</Menu.Item><Menu.Item className={item} onClick={() => setDividend(true)}><MoneyWavyIcon size={16} aria-hidden="true"/>{tr("Dividend")}</Menu.Item><Menu.SubmenuRoot><Menu.SubmenuTrigger className={item}><ArmchairIcon size={16} aria-hidden/>{tr("Pension")}<CaretRightIcon size={12} className="ml-auto" aria-hidden/></Menu.SubmenuTrigger><Menu.Portal><Menu.Positioner side="left" align="start" sideOffset={6} className="z-50"><Menu.Popup className="w-48 rounded-2xl border border-border bg-card p-2 shadow-xl outline-none">{([['contribution','Contribute'],['create','New plan'],['valuation','Update balance'],['withdrawal','Withdrawal'],['fee','Plan fee']] as const).map(([mode,label])=><Menu.Item key={mode} className={item} onClick={()=>setPension(mode)}>{tr(label)}</Menu.Item>)}</Menu.Popup></Menu.Positioner></Menu.Portal></Menu.SubmenuRoot><Menu.SubmenuRoot><Menu.SubmenuTrigger className={item}><CurrencyDollarIcon size={16} aria-hidden="true"/>{tr("Cash")}<CaretRightIcon size={12} className="ml-auto" aria-hidden="true"/></Menu.SubmenuTrigger><Menu.Portal><Menu.Positioner side="left" align="start" sideOffset={6} className="z-50"><Menu.Popup className="w-48 rounded-2xl border border-border bg-card p-2 shadow-xl outline-none">{([['DEPOSIT','Deposit'],['WITHDRAWAL','Withdrawal'],['TAX_FEE','Taxes and Fees']] as const).map(([kind,label]) => <Menu.Item key={kind} className={item} disabled={kind !== "DEPOSIT" && !funded.length} title={kind !== "DEPOSIT" && !funded.length ? tr("No cash balance") : undefined} onClick={() => setCash(kind)}>{tr(label)}</Menu.Item>)}<Menu.Separator className="my-1 border-t border-border"/><Menu.Item className={item} disabled={enabled.length < 2 || !funded.length} title={enabled.length < 2 ? tr("Enable another currency in Settings first.") : !funded.length ? tr("No cash balance") : undefined} onClick={() => setConversion(true)}><ArrowsLeftRightIcon size={16} aria-hidden="true"/>{tr("Convert currency")}</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal></Menu.SubmenuRoot><Menu.Separator className="my-1 border-t border-border"/><Menu.Item className={item} onClick={()=>window.dispatchEvent(new Event("portfolio-upload"))}><UploadSimpleIcon size={16} aria-hidden/>{tr("Upload")}</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>
    {pension?<PensionDialog initialMode={pension} hideModeTabs onClose={()=>setPension(null)}/>:null}{split?<StockSplitDialog assets={assets} onClose={()=>setSplit(false)}/>:null}{cash ? <CashDialog movementKind={cash} balances={balances} onClose={() => setCash(null)}/> : null}{conversion ? <CashDialog conversion balances={balances} onClose={() => setConversion(false)}/> : null}{dividend ? <DividendDialog assets={assets} onClose={() => setDividend(false)}/> : null}
  </>;
}
export function CashDialog({ onClose, conversion = false, movementKind = "DEPOSIT", balances, preset, onPrepared, onSaved, showBalances = true, sourceCurrencies }: { onClose: () => void; conversion?: boolean; showBalances?:boolean; sourceCurrencies?:readonly CashCurrency[]; preset?: CashFormPreset & {currency?:CashCurrency}; onPrepared?: (data:CashMovementDraft)=>Promise<EditActionResult>; onSaved?: ()=>void; movementKind?: "DEPOSIT" | "WITHDRAWAL" | "TAX_FEE"; balances?: {currency:CashCurrency;amount:string}[] }) {
 const tr = useT();

  const { enabled } = useCurrencySettings();
  const router = useRouter(), id = useId();
  const needsBalance = conversion || movementKind !== "DEPOSIT";
  const sources = needsBalance ? conversionSourceCurrencies(enabled, balances ?? []).filter(code => code !== preset?.toCurrency && (!sourceCurrencies || sourceCurrencies.includes(code))) : preset?.currency ? enabled.filter(code => code === preset.currency) : enabled;
  const [chosenCurrency, setCurrency] = useState<CashCurrency>(sources[0] ?? enabled[0]), [busy, setBusy] = useState(false), [issues, setIssues] = useState<string[]>(["Amount"]);
  const currency = sources.includes(chosenCurrency) ? chosenCurrency : sources[0] ?? enabled[0];
  const available = sources.length > 0;
  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={`${centeredPopupClass} max-h-[85dvh] overflow-y-auto`}><Dialog.Title className="text-base font-semibold">{conversion ? tr("Convert currency") : tr(movementKind === "DEPOSIT" ? "Deposit" : movementKind === "WITHDRAWAL" ? "Withdrawal" : "Taxes and Fees")}</Dialog.Title><Dialog.Description className={conversion ? "sr-only" : "mt-1 text-xs text-muted-foreground"}>{conversion ? tr("Currency exchange") : tr("Record the amount and date of this cash movement.")}</Dialog.Description><div className="mt-5 space-y-4">{showBalances ? <CashBalanceSummary balances={balances}/> : null}<Field label={tr("Currency")}><Picker aria-label={tr("Cash currency")} value={available ? currency : null} onValueChange={value => setCurrency(value as CashCurrency)} disabled={!available || busy} options={sources.map(value => ({ value, label: value }))}/></Field>{available ? <CashMovementForm key={currency} preset={preset} onPrepared={onPrepared} conversion={conversion} movementKind={movementKind} balances={balances} currency={currency} formId={id} onSaved={() => { if (onSaved) onSaved(); else { onClose(); router.refresh(); } }} onPendingChange={setBusy} onValidationChange={setIssues}/> : <p role="status" className="text-xs text-muted-foreground">{tr("No cash balance")}</p>}</div><div className="mt-6 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={onClose}>{tr("Cancel")}</button><button className={primaryButtonClass} type="submit" form={id} disabled={busy || !available || issues.length > 0}>{busy ? tr("Saving…") : tr("Save")}</button></div></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
