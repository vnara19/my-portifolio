"use client";
import {FitSingleLine} from "@/components/product/fit-single-line";
import {useSmallScreen} from "./use-small-screen";
import {columnHelp} from "../presentation/column-help";
import { WorkspaceRecordsTabs } from "./workspace-records-tabs";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { cashHoldingVisible } from "../domain/cash-holding-visibility";
import { cashDecimal } from "../domain/cash-ledger";
import { CashHoldingRows } from "./cash-holding-rows";
import { HoldingIdentity, HoldingExpandButton } from "./holding-identity";
import { AssetIcon } from "./asset-icon";
import { useCurrencySettings } from "./currency-settings-context";
import { CashBalances } from "./cash-panel";
import {ExchangeBadge} from './exchange-badge';
import { AddMenu } from "./add-menu";
import type { DividendAsset } from "../domain/dividends";
import type { CashPanelData } from "../application/get-cash-panel";
import type { ReportingCurrency } from "../domain/reporting-preference";
import { useReportingCurrency } from "./reporting-currency-context";
import {savePositionColumnsAction} from "@/app/actions/position-columns";
import { VIEW_COLUMNS, POSITION_COLUMNS, DEFAULT_POSITION_COLUMNS, positionColumns, positionCellText, holdingCellText, holdingDisplayValue, type HoldingColumn, type HoldingView } from "./holding-table-columns";
import type { PositionCurrency } from "../domain/holding-currency-metrics";
import type { HoldingAnalytics } from "../application/get-holdings-analytics";
import { PortfolioLedgerPanel } from "./portfolio-ledger";
import type { PortfolioLedger } from "../application/get-portfolio-ledger";
import { positionTitle } from "../presentation/position-display";

import { nativeUnitPrice } from "../presentation/position-display";

/** Investment table and responsive filters. Sort columns and filter using the classifications stored by the position form. */

import { englishLabel } from "@/lib/english-labels";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowsDownUpIcon,
  MagnifyingGlassIcon,
  TableIcon,
  XIcon,
} from "@phosphor-icons/react/dist/ssr";
import type { SortingState } from "@tanstack/react-table";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { parseAsArrayOf, parseAsString, useQueryStates } from "nuqs";
import { useCallback, useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";

import {
  startPortfolioAction,
  undoChangeAction,
  type EditActionResult,
} from "@/app/actions/edit-month";
import { cn } from "@/lib/utils";
import type { EditingCatalog } from "@/modules/portfolio/application/get-editing-catalog";
import type { MonthPosition, MonthPositions } from "@/modules/portfolio/application/get-month-positions";
import { categoryColor } from "@/modules/portfolio/presentation/category-colors";

import {
  primaryClassOf,
  normalizeTypeFilter,
  filterOptions,
  filterPositions,
  type PositionFilters,
} from "@/modules/portfolio/presentation/position-filters";
import { formatCurrency } from "@/modules/portfolio/presentation/portfolio-format";
import { positionHref } from "@/modules/portfolio/presentation/position-page";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";
import { EditToast, takeHandedOffToast, type EditToastState } from "@/modules/portfolio/ui/edit-toast";
import { EmptyPortfolio } from "@/modules/portfolio/ui/empty-portfolio";
import { MultiSelectFilter } from "@/modules/portfolio/ui/multi-select-filter";
import { PositionsFilterSheet, type FilterGroup } from "@/modules/portfolio/ui/positions-filter-sheet";
import { PositionFormDialog, type PositionFormTarget } from "@/modules/portfolio/ui/position-form-dialog";

const QUICK_CLASSES = ["Caixa", "Cripto", "Renda Fixa", "Renda Variável", "Reserva", "Pension"];
const list = parseAsArrayOf(parseAsString).withDefault([]);

type ColumnMeta = { align: "left" | "right"; calculated: boolean; hide: string };


const COLUMN_META: Record<string, ColumnMeta> = {
  assetName: { align: "left", calculated: false, hide: "" },

  maturityDate: { align: "left", calculated: false, hide: "hidden xl:table-cell" },
  quantity: { align: "right", calculated: false, hide: "hidden md:table-cell" },
  totalBrl: { align: "right", calculated: true, hide: "" },
  share: { align: "right", calculated: true, hide: "hidden md:table-cell" },
};

type FormState = { open: boolean; target: PositionFormTarget | null; key: number };

export function PositionsWorkspace({
  month,
  catalog,
  ledger,
  analytics = {},
  initialColumns = DEFAULT_POSITION_COLUMNS,
  summary,
  cash,
  dividendAssets = [],
  cashHistory = cash,
}: {
  cashHistory?: CashPanelData;
  dividendAssets?: DividendAsset[];
  cash?: CashPanelData;
  summary?: {currency: ReportingCurrency; value:number|null; daily:number|null; dailyPercent:number|null; totalGain:number|null}|null;
  initialColumns?: string[];
  month: MonthPositions | null;
  catalog: EditingCatalog;
  ledger?: PortfolioLedger | null;
  analytics?: Record<string,HoldingAnalytics>;
}) {
 const { formatMonthCompact, formatCurrency, formatSharePercent } = useFormatters();

 const tr = useT();

  const columnsMenuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      const menu = columnsMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    };
    const dismissWithEscape = (event: KeyboardEvent) => {
      const menu = columnsMenuRef.current;
      if (event.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissWithEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissWithEscape);
    };
  }, []);
  const [workspaceTab,setWorkspaceTab]=useState<"holdings"|"transactions">("holdings");
  const [transactionsVisited,setTransactionsVisited]=useState(false);
  const selectWorkspaceTab=(next:"holdings"|"transactions")=>{setWorkspaceTab(next);if(next==="transactions")setTransactionsVisited(true);};
  const [view,setView]=useState<HoldingView>("position");
  const reportingCurrency=useReportingCurrency();
  const { enabled: enabledCurrencies } = useCurrencySettings();
  const [positionCurrency,setPositionCurrency]=useState<PositionCurrency>("USD");
  const currencyColumns=positionColumns(positionCurrency,reportingCurrency);
  const [displaySold,setDisplaySold]=useState(false);
  const [visibleColumns,setVisibleColumns]=useState<string[]>(initialColumns);
  const [columnsSaveError,setColumnsSaveError]=useState<string|null>(null);
  const [columnsSaving,setColumnsSaving]=useState(false);
  const columnSaveQueue=useRef(Promise.resolve());
  const latestColumnSave=useRef(0);
  const changeColumns=(columns:string[])=>{
    setVisibleColumns(columns);
    setColumnsSaveError(null);
    setColumnsSaving(true);
    const request=++latestColumnSave.current;
    columnSaveQueue.current=columnSaveQueue.current.catch(()=>{}).then(async()=>{
      try{
        const result=await savePositionColumnsAction(columns);
        if(request===latestColumnSave.current&&!result.ok)setColumnsSaveError(result.message);
      }catch{if(request===latestColumnSave.current)setColumnsSaveError('Could not save columns. Please try again.');}
      finally{if(request===latestColumnSave.current)setColumnsSaving(false);}
    });
  };
  const shownColumns=view==="position"?currencyColumns.filter(column=>visibleColumns.includes(column.id)):VIEW_COLUMNS[view];
  const columnCount=shownColumns.length+1;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useQueryStates(
    {
      classe: list,
      subclasse: list,
      mercado: list,
      tipo: list,
      moeda: list,
      venc: list,
      q: parseAsString.withDefault(""),
      ordem: parseAsString.withDefault("totalBrl.desc"),
    },
    { clearOnDefault: true },
  );

  const [form, setForm] = useState<FormState>({ open: false, target: null, key: 0 });
  const [toast, setToast] = useState<EditToastState | null>(null);
  const [isUndoing, startUndo] = useTransition();
  const [isOpening, startOpening] = useTransition();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const sequence = useRef(0);

  const dismissToast = useCallback(() => setToast(null), []);

  const notify = (result: EditActionResult) =>
    setToast({
      id: ++sequence.current,
      tone: result.ok ? "success" : "error",
      message: result.message,
      undoToken: result.ok ? result.undoToken : undefined,
    });

  const undo = (token: string) =>
    startUndo(async () => {
      const result = await undoChangeAction(token);
      notify(result);

      if (result.ok && !result.month) {
        router.replace("/posicoes");
      }
    });


  useEffect(() => {
    const handed = takeHandedOffToast();

    if (handed) {
      setToast({ id: ++sequence.current, ...handed });
    }
  }, []);

  const filters: PositionFilters = {
    classes: query.classe,
    subclasses: [],
    markets: query.mercado,
    types: query.tipo.map(normalizeTypeFilter).filter(Boolean),
    currencies: query.moeda.map((currency) => ["BTC", "Altcoins"].includes(currency) ? "USD" : currency),
    maturities: query.venc,
    search: query.q,
  };
  const positions = (month?.positions ?? []).filter((position) => displaySold || !position.liquidated);
  const filtered = filterPositions(positions, filters);


  const options = filterOptions(positions, filters);
  if(cash?.available&&cash.balances.length){
    if(!options.classes.includes("Caixa"))options.classes.push("Caixa");
    if(!options.types.includes("Cash"))options.types.push("Cash");
    for(const row of cash.balances)if(!options.currencies.includes(row.currency))options.currencies.push(row.currency);
  }
  const sorting = parseSorting(query.ordem);

  if (!month || (month.positions.length === 0 && !cash?.balances.length)) {
    return (
      <>
        {cash ? <div className="mx-auto w-full max-w-[1472px] px-5 sm:px-7 xl:px-12"><CashBalances data={cash} /></div> : null}
        <div className="mx-auto w-full max-w-[1472px] px-5 pb-24 sm:px-7 xl:px-12">
          <WorkspaceRecordsTabs value={workspaceTab} onChange={selectWorkspaceTab}/>
          <div id="workspace-holdings-panel" role="tabpanel" aria-labelledby="workspace-holdings-tab" hidden={workspaceTab!=="holdings"}>
            <EmptyPositions month={month} catalog={catalog} dividendAssets={dividendAssets} balances={cashHistory?.available ? cashHistory.balances : undefined} />
            {ledger&&month?<PortfolioLedgerPanel section="months" ledger={ledger} selectedMonth={toMonthParam(month.referenceDate)}/>:null}
          </div>
          <div id="workspace-transactions-panel" role="tabpanel" aria-labelledby="workspace-transactions-tab" hidden={workspaceTab!=="transactions"} className="premium-panel mt-4 overflow-hidden rounded-[24px]">
            {transactionsVisited&&ledger&&month?<PortfolioLedgerPanel section="transactions" ledger={ledger} selectedMonth={toMonthParam(month.referenceDate)} cash={cashHistory} dividendAssets={dividendAssets}/>:null}
          </div>
        </div>
        <EditToast toast={toast} onDismiss={dismissToast} onUndo={undo} undoing={isUndoing} />
      </>
    );
  }

  const canEdit = !month.isLocked;
  const monthLabel = formatMonthCompact(month.referenceDate);
  const sort=sorting[0];
  const mobileSortColumns = [{ id: "assetName", label: "Asset" }, ...shownColumns];
  const currentSortColumn = (view==="position"?currencyColumns:POSITION_COLUMNS).find(column => column.id === (sort?.id ?? "totalBrl"));
  if (currentSortColumn && !mobileSortColumns.some(column => column.id === currentSortColumn.id)) {
    mobileSortColumns.push(currentSortColumn);
  }
  const sortedPositions = [...filtered].sort((a,b)=>{
    const column=[...(view==='position'?currencyColumns:POSITION_COLUMNS),...VIEW_COLUMNS.price,...VIEW_COLUMNS.performance,...VIEW_COLUMNS.risk].find(c=>c.id===sort?.id);
    const left=sort?.id==='assetName'?positionTitle(a.assetName,a.ticker,a.bondIssuer,a.bondSecurityType):sort?.id==='totalBrl'&&view!=='position'?a.totalBrl:column?.get(a,analytics[a.id]);
    const right=sort?.id==='assetName'?positionTitle(b.assetName,b.ticker,b.bondIssuer,b.bondSecurityType):sort?.id==='totalBrl'&&view!=='position'?b.totalBrl:column?.get(b,analytics[b.id]);
    if(left==null)return right==null?0:1;if(right==null)return -1;
    return (typeof left==='number'&&typeof right==='number'?left-right:String(left).localeCompare(String(right)))*(sort?.desc?-1:1);
  });
  const visibleCash = cash?.available ? cash.balances.filter(row=>cashHoldingVisible(row.currency,row.amount,displaySold,filters,tr("Cash"))) : [];
  const cashTotal = visibleCash.reduce((total,row)=>{
    const rate=row.currency==="BRL"?1:row.currency==="USD"?month.usdRate??cash?.ratesBrl?.USD:month.eurRate??cash?.ratesBrl?.EUR;
    return rate==null?total:total+cashDecimal(row.amount).mul(rate).toNumber();
  },0);
  const filteredTotal = sortedPositions.reduce((total, position) => total + position.totalBrl, cashTotal);
  const valueColumn=currencyColumns.find(column=>column.id==='totalBrl')!;
  const valueRows=[...sortedPositions.map(position=>({position,balance:null as typeof visibleCash[number]|null,value:view==='position'?valueColumn.get(position,analytics[position.id]) as number|null:position.totalBrl})),...visibleCash.map(balance=>{
    const rate=balance.currency==='BRL'?1:balance.currency==='USD'?month.usdRate??cash?.ratesBrl?.USD:month.eurRate??cash?.ratesBrl?.EUR;
    const target=view==='position'?reportingCurrency:'BRL',targetRate=target==='BRL'?1:target==='USD'?month.usdRate??cash?.ratesBrl?.USD:month.eurRate??cash?.ratesBrl?.EUR;
    return {position:null as typeof sortedPositions[number]|null,balance,value:view==='position'&&positionCurrency==='native'?Number(balance.amount):rate!=null&&targetRate!=null&&targetRate>0?Number(balance.amount)*rate/targetRate:null};
  })].sort((a,b)=>a.value===null?b.value===null?0:1:b.value===null?-1:(a.value-b.value)*(sort?.desc?-1:1));
  const activeFilterCount =
    filters.classes.length +
    (filters.markets?.length ?? 0) +
    filters.types.length +
    filters.currencies.length +
    filters.maturities.length +
    (filters.search ? 1 : 0);
  const occupied = new Set(month.positions.filter(position=>!position.historicalSold).map((position) => `${position.accountId}:${position.assetId}`));
  const liquidatedCount = month.positions.filter((position) => position.liquidated).length;
  const filterGroups: FilterGroup[] = [
    { key: "tipo", label: "Product Type", options: options.types, selected: filters.types, onChange: (next) => void setQuery({ tipo: next }) },
    { key: "mercado", label: "Country", options: options.markets, selected: filters.markets ?? [], onChange: (next) => void setQuery({ mercado: next }) },
    { key: "moeda", label: "Currency", options: options.currencies, selected: filters.currencies, onChange: (next) => void setQuery({ moeda: next }) },
    { key: "venc", label: "Maturity", options: options.maturities, selected: filters.maturities, onChange: (next) => void setQuery({ venc: next }) },
  ];
  const activeCount = month.positions.length - liquidatedCount + (cash?.balances.filter(row => Number(row.amount)!==0).length ?? 0);

  const openForm = (target: PositionFormTarget) =>
    setForm((current) => ({ open: true, target, key: current.key + 1 }));

  const toggleQuickClass = (assetClass: string) =>
    void setQuery({
      classe: filters.classes.includes(assetClass)
        ? filters.classes.filter((value) => value !== assetClass)
        : [...filters.classes, assetClass],
    });

  const clearFilters = () =>
    void setQuery({ classe: null, subclasse: null, mercado: null, tipo: null, moeda: null, venc: null, q: null });


  const openPosition = (position: MonthPosition, href: string) => {
    setOpeningId(position.id);
    startOpening(() => router.push(href));
  };

  const renderRow = (position: MonthPosition, rowKey: string) => (
    <PositionRow
      key={rowKey}
      position={position}
      href={positionHref(position.accountId, position.assetId, searchParams)}
      opening={isOpening && openingId === position.id}
      onOpen={openPosition}
      currency={view==="position"?positionCurrency:undefined}
      shownColumns={shownColumns}
      analytics={analytics[position.id]}
      history={ledger ? <PortfolioLedgerPanel ledger={ledger} section="transactions" compact cash={cashHistory} assetId={position.assetId} accountId={position.accountId} selectedMonth={toMonthParam(month.referenceDate)} /> : undefined}
    />
  );


  return (
    <div className="relative mx-auto w-full max-w-[1472px] px-5 py-5 pb-24 sm:px-7 sm:py-6 xl:px-12">
      <div className="ambient-glow pointer-events-none absolute top-0 right-0 -z-10 h-[460px] w-[460px]" />

      <header className="flex flex-col gap-4 border-b border-border/70 pb-4 lg:flex-row lg:flex-wrap lg:items-end lg:gap-x-8">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">{tr("Positions")}</p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.05em] sm:text-[2.1rem]">{tr("Holdings")}</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-muted-foreground" data-testid="positions-count">
            {activeCount} {activeCount === 1 ? tr("Position") : tr("Positions")}
            {liquidatedCount > 0 ? ` · ${liquidatedCount} ${liquidatedCount === 1 ? tr("Liquidated") : tr("Liquidated positions")}` : ""}
          </p>
        </div>
          <dl aria-label={tr("Portfolio summary")} className="positions-mobile-summary flex flex-wrap gap-x-6 gap-y-3 text-xs">
            {([
              ["Portfolio Value", summary?.value, null],
              ["Daily Gain", summary?.daily, summary?.dailyPercent],
              ["Total Gain", summary?.totalGain, null],
            ] as const).map(([label, amount, percent])=><div key={label}>
              <dt title={tr(columnHelp(label==="Total Gain"?"totalGain":label==="Daily Gain"?"daily":"totalBrl"))} className="text-[11px] text-muted-foreground"><FitSingleLine maxSize={11}>{tr(label)}</FitSingleLine></dt>
              <dd className={cn("mt-1 font-mono text-sm font-medium",label!=="Portfolio Value"&&amount!=null&&(amount<0?"text-destructive":amount>0?"text-primary":""))}>
                <FitSingleLine gap={0.45}>{summary?.currency===reportingCurrency&&amount!=null ? formatCurrency(amount,reportingCurrency,label!=="Portfolio Value") : "—"}
                {percent!=null&&summary?.currency===reportingCurrency ? <span className="summary-percent text-[0.86em]">({percent>0?"+":""}{percent.toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2})}%)</span> : null}
</FitSingleLine>
              </dd>
            </div>)}
          </dl>
        <div className="flex flex-col items-start gap-3 sm:items-end lg:ml-auto">
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">

            {canEdit ? (
              <AddMenu onTrade={() => openForm({ mode: "add" })} assets={dividendAssets} balances={cashHistory?.available ? cashHistory.balances : undefined}/>
            ) : null}

          </div>
        </div>
      </header>
      {cash ? <CashBalances data={cash} /> : null}
      <WorkspaceRecordsTabs value={workspaceTab} onChange={selectWorkspaceTab}/>
      <div id="workspace-holdings-panel" role="tabpanel" aria-labelledby="workspace-holdings-tab" hidden={workspaceTab!=="holdings"}>
      <section aria-label={tr("Filters")} className="mt-3 flex flex-wrap items-center gap-1.5">
        <div className="flex w-full flex-wrap items-center gap-2 sm:contents">
          <label className="relative flex h-10 min-w-0 flex-1 items-center sm:h-8 sm:w-[154px] sm:flex-none">
            <span className="sr-only">{tr("Search positions")}</span>
            <MagnifyingGlassIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-3 text-muted-foreground sm:left-2.5"
              size={14}
            />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => void setQuery({ q: event.target.value || null })}
              placeholder={tr("Search positions")}
              className="h-10 w-full rounded-xl border border-border bg-card/60 pr-2.5 pl-9 text-xs text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8 sm:rounded-lg sm:pl-8"
            />
          </label>
          <PositionsFilterSheet
            className="sm:hidden"
            groups={filterGroups}
            resultCount={sortedPositions.length}
            additionalActiveCount={filters.classes.length}
            onClear={clearFilters}
          />
        </div>
        <div className="holdings-quick-filters flex w-full flex-wrap items-center gap-1.5 sm:contents">
          {QUICK_CLASSES.filter((assetClass) => options.classes.includes(assetClass)).map((assetClass) => {
            const active = filters.classes.includes(assetClass);

            return (
              <button
                key={assetClass}
                type="button"
                aria-pressed={active}
                onClick={() => toggleQuickClass(assetClass)}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[10px] font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-8",
                  active
                    ? "border-transparent bg-foreground text-background"
                    : "border-border bg-card/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(assetClass) }} />
                {tr(englishLabel(assetClass))}
              </button>
            );
          })}
        </div>
          <div className="hidden sm:contents">
            <MultiSelectFilter label={tr("Product Type")} options={options.types} selected={filters.types} onChange={(next) => void setQuery({ tipo: next })} />
            <MultiSelectFilter label={tr("Country")} options={options.markets} selected={filters.markets ?? []} onChange={(next) => void setQuery({ mercado: next })} />
            <MultiSelectFilter label={tr("Currency")} options={options.currencies} selected={filters.currencies} onChange={(next) => void setQuery({ moeda: next })} />
            <MultiSelectFilter label={tr("Maturity")} options={options.maturities} selected={filters.maturities} onChange={(next) => void setQuery({ venc: next })} />

            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <XIcon aria-hidden="true" size={12} weight="bold" />{tr("Clear filters")}</button>
            ) : null}


          </div>
      </section>

      <section className="holdings-panel premium-panel mt-3 rounded-[24px]" aria-label={tr("Positions for the reporting month")}>
        <div className="holdings-toolbar flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2">
          <div role="tablist" aria-label={tr("Holdings view")} className="flex flex-wrap gap-1">{(['position','price','performance','risk'] as const).map(item=><button key={item} type="button" role="tab" aria-selected={view===item} onClick={()=>setView(item)} className={cn("rounded-lg px-3 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary",view===item?"bg-primary/15 text-primary":"text-muted-foreground hover:text-foreground")}>{tr(item[0].toUpperCase()+item.slice(1))}</button>)}</div>
          {view==='position' ? <div role="group" data-position-currency aria-label={tr("Position currency")} className="flex items-center rounded-lg border border-border p-1">{([{value:'USD',label:reportingCurrency},{value:'native',label:'Asset Currency'}] as const).map(item=><button key={item.value} type="button" aria-pressed={positionCurrency===item.value} onClick={()=>setPositionCurrency(item.value)} className={cn("min-h-8 rounded-md px-3 py-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary",positionCurrency===item.value?"bg-primary/15 text-primary":"text-muted-foreground")}>{tr(item.label)}</button>)}</div> : null}
          <div className="holdings-secondary-controls flex items-center gap-4"><label className="flex items-center gap-2 text-xs text-muted-foreground">{tr("Show Closed and Zero Balances")}<button type="button" role="switch" aria-label={tr("Show Closed and Zero Balances")} aria-checked={displaySold} onClick={()=>setDisplaySold(old=>!old)} className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",displaySold?"bg-primary":"bg-muted")}><span className={cn("inline-block size-3.5 rounded-full transition-transform",displaySold?"translate-x-[18px] bg-primary-foreground":"translate-x-0.5 bg-muted-foreground")}/></button></label>{view==='position' ? <details ref={columnsMenuRef} className="relative"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden"><TableIcon aria-hidden size={13}/>{tr("Columns")}</summary><fieldset className="absolute right-0 top-full z-30 mt-2 max-h-[min(24rem,60dvh)] w-64 space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-4 shadow-xl"><legend className="sr-only">{tr("Customize Position Columns")}</legend>{currencyColumns.map(column=><label key={column.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={visibleColumns.includes(column.id)} onChange={e=>changeColumns(e.target.checked?[...visibleColumns,column.id]:visibleColumns.filter(id=>id!==column.id))} className="accent-primary"/>{tr(column.label)}</label>)}</fieldset></details> : null}</div>
        </div>
        {view==='position'&&columnsSaving ? <p role="status" className="px-4 py-1 text-[10px] text-muted-foreground">{tr("Saving columns…")}</p> : null}
        {view==='position'&&columnsSaveError ? <p role="alert" className="px-4 py-2 text-xs text-destructive">{columnsSaveError} <button type="button" className="underline" onClick={()=>changeColumns(visibleColumns)}>{tr("Retry")}</button></p> : null}
        <div className="holdings-sort-controls flex items-center gap-2 border-b border-border px-4 py-3 sm:hidden">
          <label htmlFor="mobile-holdings-sort" className="shrink-0 text-xs text-muted-foreground">{tr("Sort by")}</label>
          <select id="mobile-holdings-sort" aria-label={tr("Sort holdings")} value={sort?.id ?? "totalBrl"} onChange={event => void setQuery({ ordem: `${event.target.value}.${sort?.desc ? "desc" : "asc"}` })} className="min-w-0 flex-1 appearance-none rounded-lg border border-border bg-background bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2216%22%20height=%2216%22%20viewBox=%220%200%2024%2024%22%20fill=%22none%22%20stroke=%22%238b9690%22%20stroke-width=%222%22%3E%3Cpath%20d=%22m6%209%206%206%206-6%22/%3E%3C/svg%3E')] bg-size-[16px] bg-position-[right_12px_center] bg-no-repeat py-2 pr-10 pl-3 text-xs">
            {mobileSortColumns.map(column => <option key={column.id} value={column.id}>{tr(column.label)}</option>)}
          </select>
          <button type="button" aria-label={sort?.desc ? tr("Sort ascending") : tr("Sort descending")} onClick={() => void setQuery({ ordem: `${sort?.id ?? "totalBrl"}.${sort?.desc ? "asc" : "desc"}` })} className="grid size-10 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground">{sort?.desc ? <ArrowDownIcon size={16} /> : <ArrowUpIcon size={16} />}</button>
        </div>
        <div className="overflow-x-auto">
          <table className={cn("mobile-record-table holdings-record-table w-full border-collapse text-left",view!=="position"&&"holdings-compact-table")}>
            <thead>
              <tr className="border-b border-border/60 text-[10px] font-semibold text-muted-foreground">{[{id:'assetName',label:'Asset'},...shownColumns].map(column=><th key={column.id} className={cn("px-4 py-3 whitespace-nowrap",column.id==='assetName'?"sm:w-[292px] sm:min-w-[292px] sm:max-w-[292px] pl-12 text-left":"text-right")} aria-sort={sort?.id===column.id?(sort.desc?'descending':'ascending'):'none'}><button type="button" title={tr(columnHelp(column.id))} onClick={()=>void setQuery({ordem:`${column.id}.${sort?.id===column.id&&!sort.desc?'desc':'asc'}`})} className="inline-flex items-center gap-1 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary">{tr(column.label)}{sort?.id===column.id ? (sort.desc ? <ArrowDownIcon size={10}/> : <ArrowUpIcon size={10}/>) : <ArrowsDownUpIcon size={10} className="opacity-50"/>}</button></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border/55">
              {sortedPositions.length === 0 && visibleCash.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-10 text-center text-sm text-muted-foreground">{tr("No positions match the filters.")}</td>
                </tr>
              ) : (
                sort?.id==='totalBrl'?valueRows.map(row=>row.position?renderRow(row.position,row.position.id):<CashHoldingRows key={`cash:${row.balance!.currency}`} data={{...cash!,balances:[row.balance!]}} columns={shownColumns} native={view!=='position'||positionCurrency==='native'} showZero={displaySold} reportingCurrency={reportingCurrency} usdRate={month.usdRate} eurRate={month.eurRate??null} totalBrl={month.totalBrl} filters={filters}/>):sortedPositions.map((position) => renderRow(position, position.id))
              )}
              {cash?.available&&sort?.id!=='totalBrl' ? <CashHoldingRows data={cash} columns={shownColumns} native={view!=="position"||positionCurrency==="native"} showZero={displaySold} reportingCurrency={reportingCurrency} usdRate={month.usdRate} eurRate={month.eurRate??null} totalBrl={month.totalBrl} filters={filters}/> : null}
            </tbody>
            <tfoot>
              <tr className="border-t border-border/70 text-xs">
                <td colSpan={columnCount} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <span className="text-muted-foreground">
                      {sortedPositions.length + visibleCash.length} {" " + tr("of") + " "}{positions.length + (cash?.balances.length??0)} {" " + tr("Positions")}</span>
                    {enabledCurrencies.map(code => <FooterValue key={code} label={tr("Total {0}", {"0": String(code)})} value={portfolioEquivalent(filteredTotal, code, month.usdRate, month.eurRate ?? null)} />)}
                    <FooterValue label={tr("Weight")} value={formatSharePercent(month.totalBrl === 0 ? 0 : (filteredTotal / month.totalBrl) * 100)} />
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {ledger ? <PortfolioLedgerPanel section="months" ledger={ledger} selectedMonth={toMonthParam(month.referenceDate)} /> : null}
      </div>
      <div id="workspace-transactions-panel" role="tabpanel" aria-labelledby="workspace-transactions-tab" hidden={workspaceTab!=="transactions"} className="premium-panel mt-4 overflow-hidden rounded-[24px]">
        {transactionsVisited&&ledger ? <PortfolioLedgerPanel section="transactions" ledger={ledger} selectedMonth={toMonthParam(month.referenceDate)} cash={cashHistory} dividendAssets={dividendAssets} /> : null}
      </div>

      <PositionFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
        target={form.target}
        formKey={form.key}
        catalog={catalog}
        month={{
          id: month.id,
          label: monthLabel,
          isCurrent: month.isCurrent,
          quotes: month.quotes,
          referenceDate: month.referenceDate,
        }}
        occupied={occupied}
        cashBalances={cashHistory?.available ? cashHistory.balances : undefined}
        onSaved={notify}
      />

      <EditToast toast={toast} onDismiss={dismissToast} onUndo={undo} undoing={isUndoing} />
    </div>
  );
}

function PositionRow({
  position,
  href,
  opening,
  onOpen,
  shownColumns,
  currency,
  analytics,
  history,
}: {
  history?: ReactNode;
  position: MonthPosition;
  shownColumns: HoldingColumn[];
  currency?: PositionCurrency;
  analytics?: HoldingAnalytics;
  href: string;
  opening: boolean;
  onOpen: (position: MonthPosition, href: string) => void;
}) {
 const intl = useIntlLocale();
 const { formatDay } = useFormatters();

 const tr = useT();
 const [expanded,setExpanded]=useState(false);
 const mobile=useSmallScreen();



  const openFromRow = (event: MouseEvent<HTMLTableRowElement>) => {
    if (event.defaultPrevented || event.button !== 0) {
      return;
    }

    if ((event.target as HTMLElement).closest("a, button, input, select, textarea, [role='combobox']")) {
      return;
    }

    if (window.getSelection()?.toString()) {
      return;
    }

    if (event.metaKey || event.ctrlKey) {
      window.open(href, "_blank", "noopener");
      return;
    }

    onOpen(position, href);
  };

  return (
    <>
      <tr
        data-testid="position-row"
        onClick={openFromRow}
        aria-busy={opening || undefined}
        className={cn(
          "group cursor-pointer transition-[background-color,opacity] duration-150 hover:bg-white/[0.018]",
          position.liquidated && "text-muted-foreground opacity-60 hover:opacity-90",
          opening && "bg-primary/[0.04] opacity-70",
        )}
      >
        <Cell id="assetName">
          <div className="flex min-w-0 items-start gap-2 sm:w-[260px]">
          {history ? <HoldingExpandButton label={tr("Show asset transactions")} expanded={expanded} onClick={()=>setExpanded(old=>!old)}/> : <span aria-hidden="true" className="size-6 shrink-0"/>}
          <Link prefetch={false}
            href={href}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
                return;
              }

              event.preventDefault();
              onOpen(position, href);
            }}
            className="min-w-0 flex-1 rounded-sm text-xs font-medium text-foreground/90 underline-offset-4 outline-none transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <HoldingIdentity maturity={position.maturityDate?formatDay(parseDay(position.maturityDate)):null} color={categoryColor(primaryClassOf(position))} classLabel={tr(englishLabel(primaryClassOf(position)))} icon={<AssetIcon compact symbol={position.ticker??position.assetName} name={position.assetName} assetType={position.assetType} quoteSymbol={position.quoteSymbol} productType={position.productType}/>} ticker={position.ticker&&!position.ticker.startsWith("TD:")&&position.assetType!=="international-bond"?position.ticker.replace(/\.(SAO|SA)$/i, ""):null} name={positionTitle(position.assetName,position.ticker,position.bondIssuer,position.bondSecurityType)}/>
          </Link>
          </div>

          {position.liquidated ? (
            <span
              data-testid="position-liquidated"
              className="ml-2 inline-flex items-center rounded-full border border-border px-1.5 py-px align-middle text-[9px] font-semibold tracking-[0.08em] text-muted-foreground uppercase"
            >{tr("Liquidated")}</span>
          ) : null}

        </Cell>
        {expanded&&history&&mobile?<td data-mobile-record-details colSpan={shownColumns.length+1}><section aria-label={tr("Asset transactions")} className="overflow-hidden rounded-xl border border-border bg-card"><h3 className="border-b border-border px-3 py-2 text-xs font-semibold">{tr("Transactions")}</h3>{history}</section></td>:null}
        {shownColumns.map(column=>{const value=holdingDisplayValue(column,position,analytics);const signed=['priceGain','fxGain','unrealized','unrealizedPercent','daily','dailyPercent','totalGain','totalPercent','change','changePercent','annualized'].includes(column.id)||column.id.startsWith('perf-');return <td key={column.id} data-label={tr(column.label)} aria-label={value===null&&column.format!=="text"?tr(position.assetType==="pension"||column.id==="marketCap"?"Data unavailable.":"Data unavailable; displayed as zero."):undefined} className={cn("px-4 py-3 text-right align-top font-mono text-xs whitespace-nowrap",(value===0||value===null&&column.format!=="text")?'text-muted-foreground':signed&&typeof value==='number'?(value<0?'text-destructive':value>0?'text-primary':'text-muted-foreground'):'text-foreground/85')}>{column.id==="exchange"&&typeof value==="string"?<ExchangeBadge exchange={tr(value)}/>:currency ? column.format==="text"?tr(positionCellText(column,position,analytics,currency,intl)):positionCellText(column,position,analytics,currency,intl) : tr(holdingCellText(column,position,analytics,intl))}</td>;})}
      </tr>
      {expanded && history && !mobile ? <tr data-record-details><td colSpan={shownColumns.length+1} className="p-2 sm:p-3"><section aria-label={tr("Asset transactions")} className="overflow-hidden rounded-xl border border-border bg-card"><h3 className="border-b border-border px-3 py-2 text-xs font-semibold">{tr("Transactions")}</h3>{history}</section></td></tr> : null}
    </>
  );
}


function Cell({ id, children }: { id: string; children: ReactNode }) {
  const meta = COLUMN_META[id];

  return (
    <td
      data-record-heading={id === "assetName" ? "" : undefined}
      className={cn(
        "px-4 py-3 align-top",
        id === "assetName" && "sm:w-[292px] sm:min-w-[292px] sm:max-w-[292px]",
        meta.align === "right" && "text-right",
        meta.calculated && "bg-white/[0.012]",
        meta.hide,
      )}
    >
      {children}
    </td>
  );
}

function FooterValue({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
 const tr = useT();

  return (
    <span className="inline-flex items-baseline gap-2">
      <span className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">{tr(englishLabel(label))}</span>
      <span className={cn("font-mono text-sm", emphasis ? "text-primary" : "text-foreground")}>{value}</span>
    </span>
  );
}

function parseSorting(value: string): SortingState {
  const [id, direction] = value.split(".");

  return id && (id==='assetName'||[...POSITION_COLUMNS,...VIEW_COLUMNS.price,...VIEW_COLUMNS.performance,...VIEW_COLUMNS.risk].some(c=>c.id===id)) ? [{ id, desc: direction !== "asc" }] : [{ id: "totalBrl", desc: true }];
}

function portfolioEquivalent(totalBrl: number, currency: "BRL" | "USD" | "EUR", usdRate: number | null, eurRate: number | null) {
  const value = nativeUnitPrice(totalBrl, currency, usdRate, eurRate);
  return value === null ? `${currency} —` : formatCurrency(value, currency);
}


function parseDay(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}


function EmptyPositions({ month, catalog, dividendAssets, balances }: { month: MonthPositions | null; catalog: EditingCatalog; dividendAssets: DividendAsset[]; balances?: CashPanelData["balances"] }) {
 const { formatMonthCompact } = useFormatters();

 const tr = useT();

  const router = useRouter();
  const searchParams = useSearchParams();
  const [form, setForm] = useState<FormState>({ open: false, target: null, key: 0 });
  const [toast, setToast] = useState<EditToastState | null>(null);
  const [isStarting, startStarting] = useTransition();


  const [pendingAdd, setPendingAdd] = useState(() => searchParams.get("incluir") === "1");
  const sequence = useRef(0);
  const dismissToast = useCallback(() => setToast(null), []);
  const editable = month !== null && !month.isLocked;
  const formOpen = form.open || (pendingAdd && editable);

  const closeForm = () => {
    setForm((current) => ({ ...current, open: false }));
    setPendingAdd(false);

    if (searchParams.get("incluir") === "1") {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("incluir");
      router.replace(params.size > 0 ? `/posicoes?${params}` : "/posicoes", { scroll: false });
    }
  };

  if (month && month.isLocked) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <span className="grid size-12 place-items-center rounded-2xl border border-border bg-card text-primary">
          <TableIcon aria-hidden="true" size={22} weight="duotone" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-[-0.04em]">{tr("No positions in this reporting month")}</h1>
      </div>
    );
  }

  const add = () => {
    if (editable) {
      setForm((current) => ({ open: true, target: { mode: "add" }, key: current.key + 1 }));
      return;
    }

    startStarting(async () => {
      const result = await startPortfolioAction();

      if (!result.ok) {
        setToast({ id: ++sequence.current, tone: "error", message: result.message });
        return;
      }

      setPendingAdd(true);
      router.refresh();
    });
  };

  return (
    <>
      <EmptyPortfolio title={tr("No positions yet")} actions={<AddMenu onTrade={add} assets={dividendAssets} balances={balances} disabled={isStarting || (pendingAdd && !editable)}/>} />
      {month ? (
        <PositionFormDialog
          open={formOpen}
          onOpenChange={(open) => (open ? setForm((current) => ({ ...current, open })) : closeForm())}
          target={form.target ?? { mode: "add" }}
          formKey={form.key}
          catalog={catalog}
          month={{
            id: month.id,
            label: formatMonthCompact(month.referenceDate),
            isCurrent: month.isCurrent,
            quotes: month.quotes,
            referenceDate: month.referenceDate,
          }}
          occupied={new Set()}
          cashBalances={balances}
          onSaved={(result) =>
            setToast({ id: ++sequence.current, tone: result.ok ? "success" : "error", message: result.message })
          }
        />
      ) : null}
      <EditToast toast={toast} onDismiss={dismissToast} onUndo={() => undefined} undoing={false} />
    </>
  );
}
