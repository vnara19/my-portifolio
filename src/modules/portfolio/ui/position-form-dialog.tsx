"use client";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";



/** Single-page position creation with existing edit sections. Picker values preserve database keys while labels are displayed in English. */

import { purchaseCost, treasuryUnitPriceFromTotal } from "../domain/purchase-cost";
import { FieldFeedbackProvider, type FieldFeedback } from "./field-feedback";
import { SavingsForm } from "./savings-form";
import { CashBalanceSummary, type CashBalanceAmounts } from "./cash-balance-summary";
import { CashMovementForm } from "./cash-movement-form";
import type { CashCurrency } from "../domain/cash-ledger";
import { fixedIncomeProducts, FIXED_INCOME_REGIONS, type FixedIncomeGroup } from "../domain/fixed-income-navigation";
import { InternationalBondForm } from "./international-bond-form";
import { productType, LEGACY_DEBT_PRODUCTS } from "../presentation/asset-classification";
import { englishLabel } from "@/lib/english-labels";

import { Dialog } from "@base-ui/react/dialog";
import { Tabs } from "@base-ui/react/tabs";
import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  LockSimpleIcon,
  WarningCircleIcon,
  XCircleIcon,
  XIcon,
} from "@phosphor-icons/react/dist/ssr";
import { useEffect, useId, useState, useTransition, type ReactNode } from "react";

import { addPositionAction, editPositionAction, type EditActionResult } from "./cash-aware-actions";
import { Button } from "@/components/ui/button";
import { fixedIncomeName, fixedIncomeAllocation, brazilianFixedIncomeSchema, type BrazilianFixedIncome } from "@/modules/portfolio/domain/brazilian-fixed-income";
import { automaticAllocation } from "@/modules/portfolio/domain/automatic-allocation";
import { isMarketKind, marketAllocation } from "@/modules/portfolio/domain/market-assets";
import { DatePicker } from "@/components/ui/date-picker";
import { Picker } from "@/components/ui/picker";
import { cn } from "@/lib/utils";
import type { EditingCatalog } from "@/modules/portfolio/application/get-editing-catalog";
import type { MonthPosition, MonthQuote } from "@/modules/portfolio/application/get-month-positions";
import {
  ASSET_KIND_DEFINITIONS,
  isCashKind,
  baseCurrencyOf,
  buildAssetKey,
  cleanName,
  defaultAllocation,
  normalizeKey,
  normalizeTicker,
  tickerHint,
  USD_SYMBOL,
  type AssetKind,
} from "@/modules/portfolio/domain/asset-kinds";
import {
  ASSET_TYPE_LABELS,
  ASSET_TYPES,
  classificationIssue,
  type AssetType,
} from "@/modules/portfolio/domain/classification";
import { indexerOfSubclass, supportsAutoIncome, type AutoIncomeIndexer } from "@/modules/portfolio/domain/fixed-income-policy";
import { treasuryYieldLabel, treasuryIndexerLabel } from "@/modules/portfolio/domain/treasury-purchase";
import type { TreasuryCatalogBond } from "@/modules/quotes/domain/treasury";
import { prefetchTreasuryCatalog, TreasuryPicker } from "@/modules/portfolio/ui/treasury-picker";
import { parseLocaleNumber, normalizeLocaleNumberInput } from "@/modules/portfolio/presentation/portfolio-format";
import {
  backdropClass,
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/modules/portfolio/ui/edit-dialogs";
import { providerLabel } from "@/modules/quotes/domain/quote-refresh";
import {
  tickerCheckAllowsSaving,
  type CoinCandidate,
  type TickerCheckResponse,
} from "@/modules/quotes/domain/ticker-check";


export type PositionFormMonth = { id: string; label: string; isCurrent: boolean; quotes: MonthQuote[]; referenceDate: Date };
export type PositionFormTarget = { mode: "add" } | { mode: "edit"; position: MonthPosition };

type TabKey = "geral" | "ativo" | "rateio" | "revisar";

type AllocationRow = { key: number; assetClass: string; subclass: string; duration: string; weight: string; rate: string };

function rateText(rate: number | null | undefined) {
  return rate === null || rate === undefined ? "" : String(rate);
}
type Issue = { tab: TabKey; message: string };

const TABS: { key: TabKey; label: string }[] = [
  { key: "geral", label: "Overall" },
  { key: "ativo", label: "Asset" },
];
const CHECK_DEBOUNCE_MS = 500;

const POSITION_CATEGORIES = [
  { value: "listed", label: "Stocks & Listed Funds", hint: "Stocks, ETFs, UCITS, REITs, FIIs and ETCs" },
  { value: "fixed", label: "Fixed Income", hint: "Bonds & Bank Deposits" },
  { value: "crypto", label: "Cryptocurrency", hint: "Coins, Altcoins and Stablecoins" },
  { value: "cash", label: "Cash", hint: "USD, EUR, BRL" },
  { value: "savings", label: "Savings", hint: "Savings Accounts" },
] as const;
type PositionCategory = typeof POSITION_CATEGORIES[number]["value"];
const CATEGORY_KINDS = {
  listed: ["us-market", "eu-market", "br-market"],
  fixed: ["international-bond", "fixed-income"],
} as const satisfies Record<string, readonly AssetKind[]>;
const SAVINGS_PRODUCTS = [
  { country: "Ireland", value: "revolut-instant", label: "Revolut Instant Access Savings", currency: "EUR" },
  { country: "Brazil", value: "itau-reserve", label: "Itaú Reserve", currency: "BRL" },
] as const;
const SAVINGS_COUNTRIES = [...new Set(SAVINGS_PRODUCTS.map(({ country }) => country))]
  .map(country => ({ value: country, label: country }));

function kindOption(value: AssetKind) {
  const { label, hint } = ASSET_KIND_DEFINITIONS[value];
  return { value, label: englishLabel(label), hint };
}


const popupClass =
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(800px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0";

export function PositionFormDialog({
  open,
  onOpenChange,
  target,
  formKey,
  catalog,
  month,
  occupied,
  cashBalances,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  target: PositionFormTarget | null;

  formKey: number;
  catalog: EditingCatalog;
  month: PositionFormMonth;

  occupied: Set<string>;
  cashBalances?: CashBalanceAmounts;
  onSaved: (result: EditActionResult) => void;
}) {


  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClass} />
        <Dialog.Popup className={popupClass} data-testid="position-form">
          {target ? (
            <PositionForm
              key={formKey}
              target={target}
              catalog={catalog}
              month={month}
              occupied={occupied}
              cashBalances={cashBalances}
              onSaved={(result) => {
                onSaved(result);
                onOpenChange(false);
              }}
            />
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PositionForm({
  target,
  catalog,
  month,
  occupied,
  cashBalances,
  onSaved,
}: {
  target: PositionFormTarget;
  catalog: EditingCatalog;
  month: PositionFormMonth;
  occupied: Set<string>;
  cashBalances?: CashBalanceAmounts;
  onSaved: (result: EditActionResult) => void;
}) {
 const { formatPriceBrl, formatCurrency, formatBrl } = useFormatters();

 const tr = useT();

  const editing = target.mode === "edit" ? target.position : null;
  const [tab, setTab] = useState<TabKey>("geral");
  const [showIssues, setShowIssues] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const bondFormId = useId();
  const [bondSaving, setBondSaving] = useState(false);
  const [bondIssues, setBondIssues] = useState<string[]>(["Bond details"]);


  // General settings.
  const [reviewProduct, setReviewProduct] = useState<string | null>(editing?.productType && (LEGACY_DEBT_PRODUCTS as readonly string[]).includes(editing.productType) ? editing.productType : null);
  const [fiProduct, setFiProduct] = useState<"CDB" | "LCI" | "LCA">("CDB");
  const [fiIssuer, setFiIssuer] = useState("");
  const [fiIndexer, setFiIndexer] = useState<"CDI" | "PRE" | "IPCA">("CDI");
  const [fiQuantity, setFiQuantity] = useState("");
  const [fiRate, setFiRate] = useState("");
  const [category, setCategory] = useState<PositionCategory | null>(null);
  const [fixedGroup,setFixedGroup] = useState<FixedIncomeGroup | null>(null);
  const [governmentCountry,setGovernmentCountry] = useState<string | null>(null);
  const [savingsCountry, setSavingsCountry] = useState<string | null>(null);
  const [savingsProductId, setSavingsProductId] = useState<string | null>(null);
  const savingsProduct = SAVINGS_PRODUCTS.find(({ value }) => value === savingsProductId);
  const groupedKind = category === "listed";
  const kindLabel = category === "listed" ? "Market" : "Fixed Income Type";
  const [kind, setKind] = useState<AssetKind | null>(null);
  const bondEntry = !editing && kind === "international-bond";
  const savingsEntry = !editing && kind === "savings";
  const cashEntry = !editing && isCashKind(kind);
  const delegatedEntry = bondEntry || savingsEntry || cashEntry;
  const busy = isSaving || (delegatedEntry && bondSaving);
  const [verificationEpoch, setVerificationEpoch] = useState(0);
  const [assetName, setAssetName] = useState(editing?.assetName ?? "");
  const [value, setValue] = useState(editing ? editableValue(editing) : "");

  const initialKind = "CONTRIBUTION" as const;
  const [latestPurchaseDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [selectedTreasury, setSelectedTreasury] = useState<TreasuryCatalogBond | null>(null);
  const [contractedRate, setContractedRate] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [commission, setCommission] = useState("0");
  const firstFutureDay = new Date(Date.parse(latestPurchaseDay) + 86_400_000).toISOString().slice(0, 10);
  const [purchaseDate, setPurchaseDate] = useState(latestPurchaseDay);
  const strategy = "";
  // Asset details.
  const [tickerText, setTickerText] = useState("");
  const [coinChoice, setCoinChoice] = useState<{ symbol: string; id: string } | null>(null);
  const [coinCandidates, setCoinCandidates] = useState<{ symbol: string; coins: CoinCandidate[] } | null>(null);
  const [manualPrice, setManualPrice] = useState("");


  const [valueKind, setValueKind] = useState<"quantity" | "amount">("quantity");
  const [maturity, setMaturity] = useState(editing?.maturityDate ?? "");


  const [assetType, setAssetType] = useState<AssetType | null>(editing?.assetType ?? null);

  const [rows, setRows] = useState<AllocationRow[] | null>(() =>
    editing
      ? editing.allocations.map((allocation, index) => ({
          key: index,
          assetClass: allocation.assetClass,
          subclass: allocation.subclass,
          duration: allocation.duration,
          weight: formatWeight(allocation.weight),
          rate: rateText(allocation.ratePercent),
        }))
      : null,
  );


  const [autoIncome, setAutoIncome] = useState(editing?.autoIncome ?? false);
  const [appliedOn, setAppliedOn] = useState(() => defaultAppliedOn());

  const quoteOf = (symbol: string) => month.quotes.find((entry) => entry.symbol === symbol)?.valueBrl ?? null;


  const account = catalog.portfolioAccountId ? { accountId: catalog.portfolioAccountId } : {};

  const resetFields = () => {
    setBondIssues(["Bond details"]);
    setFiProduct("CDB"); setFiIssuer(""); setFiIndexer("CDI"); setFiRate(""); setFiQuantity("");
    setSelectedTreasury(null); setContractedRate("");
    setAssetName(""); setValue(""); setTickerText(""); setManualPrice("");
    setCoinChoice(null); setCoinCandidates(null); setSide("BUY");
    setPurchasePrice(""); setCommission("0"); setPurchaseDate(latestPurchaseDay);
    setValueKind("quantity"); setMaturity("");
    setAssetType(null); setRows(null); setAutoIncome(false);
    setAppliedOn(defaultAppliedOn()); setTab("geral");
    setShowIssues(false); setError(null); setVerificationEpoch((current) => current + 1);
  };
  const chooseKind = (next: AssetKind | null) => {
    if (next === kind) return;
    resetFields();
    setBondIssues([isCashKind(next) ? "Cash details" : "Investment details"]);
    setKind(next);
    if (next === "fixed-income") setAutoIncome(true);
    if (next === "treasury") void prefetchTreasuryCatalog().catch(() => undefined);
  };


  const definition = kind ? ASSET_KIND_DEFINITIONS[kind] : null;
  const inputSymbol =
    (definition?.ticker === "usd" || definition?.ticker === "eur")
      ? normalizeTicker(kind!, "")
      : definition?.ticker === "market" && kind
        ? normalizeTicker(kind, tickerText)
        : null;
  const chosenCoinId = kind === "crypto" && inputSymbol && coinChoice?.symbol === inputSymbol ? coinChoice.id : null;
  const check = useTickerCheck(
    month.id,
    !editing && definition?.ticker === "market" ? kind : null,
    kind === "eu-market" ? tickerText.trim().toUpperCase() || null : inputSymbol,
    chosenCoinId,
    verificationEpoch,
  );
  const symbol = kind === "eu-market" && check.state === "done" && check.response.status === "found" ? check.response.symbol : inputSymbol;
  const checkedCoins = check.state === "done" && check.response.status === "found" ? check.response.coins : undefined;

  if (symbol && checkedCoins && coinCandidates?.symbol !== symbol) {
    setCoinCandidates({ symbol, coins: checkedCoins });
  }

  const coins = kind === "crypto" && symbol && coinCandidates?.symbol === symbol ? coinCandidates.coins : null;
  const checkedCoinId =
    check.state === "done" && check.response.status === "found" ? (check.response.coinId ?? null) : null;
  const automaticName = !editing && definition?.ticker === "market";
  const response = check.state === "done" ? check.response : null;
  const identity = response?.status === "found" ? response.identity : undefined;
  const purchaseEntry = !editing && kind !== null && (isMarketKind(kind) || kind === "crypto" || kind === "treasury");
  const tradeCurrency = identity?.currency ?? (kind === "crypto" ? "USD" : kind === "treasury" ? "BRL" : null);
  const priceNative = response?.status === "found" ? response.priceNative ?? null : null;
  const enteredPurchaseAmount = parseLocaleNumber(purchasePrice);
  const treasuryUnits = parseLocaleNumber(value);
  const purchaseUnit = kind === "treasury" ? enteredPurchaseAmount !== null && treasuryUnits !== null && treasuryUnits > 0 ? enteredPurchaseAmount / treasuryUnits : null : enteredPurchaseAmount;
  const purchaseFee = kind === "treasury" ? 0 : parseLocaleNumber(commission);
  const fixedIncomeEntry = !editing && kind === "fixed-income";
  const fixedContract: BrazilianFixedIncome | null = fixedIncomeEntry ? { product: fiProduct, issuer: fiIssuer.trim(), indexer: fiIndexer, rate: normalizeLocaleNumberInput(fiRate) ?? "", basis: "BUSINESS_252", ...(fiQuantity.trim() ? { purchaseQuantity: normalizeLocaleNumberInput(fiQuantity) ?? "" } : {}) } : null;
  const typedName = fixedContract ? fixedIncomeName(fixedContract, maturity, appliedOn) : automaticName
    ? cleanName(selectedTreasury?.name ?? catalog.assets.find((asset) => symbol !== null && asset.quoteSymbol === symbol)?.name ?? (response?.status === "found" ? response.name : null) ?? symbol ?? "").slice(0, 80)
    : cashEntry ? `Cash ${baseCurrencyOf(kind!, symbol)}` : cleanName(assetName);
  const treasuryMaturity = (editing?.quoteSymbol ?? (kind === "treasury" ? symbol : null))?.startsWith("TD:")
    ? (editing?.quoteSymbol ?? symbol)!.slice(-10) : null;
  const maturityDate = treasuryMaturity ?? ((editing ? allowsMaturityOf(editing) : definition?.allowsMaturity) && maturity ? maturity : null);
  const assetKey =
    !editing && definition && normalizeKey(typedName) && (definition.ticker === null ? typedName : symbol)
      ? buildAssetKey({ name: typedName, ticker: symbol, institutionName: "Portfolio", maturityDate })
      : null;
  const catalogAsset = !fixedIncomeEntry && assetKey ? catalog.assets.find((asset) => asset.normalizedKey === assetKey || (definition?.ticker === "market" && symbol !== null && asset.quoteSymbol === symbol)) : undefined;
  const isNewAsset = !editing && assetKey !== null && !catalogAsset;
  const needsManualPrice =
    isNewAsset &&
    definition?.ticker === "market" &&
    !purchaseEntry && (response?.status === "unavailable" || (response?.status === "found" && !month.isCurrent));
  const manualPriceValue = parseLocaleNumber(manualPrice);
  const treasury = !editing && kind === "treasury";

  const officialTreasuryPrice =
    treasury && isNewAsset && response?.status === "found" && month.isCurrent ? response.priceBrl : null;
  const showPriceField = !treasury && (needsManualPrice || officialTreasuryPrice !== null);
  const ownTreasuryPrice = officialTreasuryPrice !== null && manualPriceValue !== null && manualPriceValue > 0;


  let price: number | null = null;
  let missingQuoteSymbol: string | null = null;
  let tickerIssue: string | null = null;

  if (editing) {
    price = editing.unitPriceBrl;
  } else if (catalogAsset) {
    price = catalogAsset.quoteSymbol ? quoteOf(catalogAsset.quoteSymbol) : null;
    missingQuoteSymbol = catalogAsset.quoteSymbol && !price ? catalogAsset.quoteSymbol : null;
  } else if (definition?.ticker === "usd" || definition?.ticker === "eur") {
    price = quoteOf(symbol!);
  } else if (definition?.ticker === "market") {
    if (!symbol) {
      tickerIssue = "Enter a valid ticker.";
    } else if (identity && !identity.exposure) {
      tickerIssue = "This fund cannot be added until its asset class has been identified.";
    } else if (!tickerCheckAllowsSaving(response)) {
      tickerIssue = check.state === "checking" || check.state === "idle" ? "Wait for ticker verification." : "Verify the ticker.";
    } else if (response.status === "known" || (response.status === "found" && month.isCurrent)) {
      price = ownTreasuryPrice ? manualPriceValue : response.priceBrl;
    } else if (needsManualPrice) {
      price = manualPriceValue !== null && manualPriceValue > 0 ? manualPriceValue : null;
    }
  }

  const quoted = editing ? Boolean(editing.quoteSymbol) : catalogAsset ? Boolean(catalogAsset.quoteSymbol) : Boolean(definition?.ticker);
  const quoteSymbol = editing ? editing.quoteSymbol : (catalogAsset?.quoteSymbol ?? symbol);
  const amountMode = treasury && !purchaseEntry && valueKind === "amount";
  const valueLabel =
    !editing && !kind
      ? "Quantity or balance"
      : amountMode
        ? "Position value (BRL)"
        : treasury
          ? "Number of securities"
          : quoteSymbol === USD_SYMBOL || quoteSymbol === "EUR"
            ? `Balance (${quoteSymbol})`
            : quoted
              ? "Quantity"
              : "Balance (BRL)";
  const parsedValue = parseLocaleNumber(value);

  const positionTotal =
    parsedValue === null ? null : amountMode ? parsedValue : quoted ? (price === null ? null : parsedValue * price) : parsedValue;
  const impliedQuantity = amountMode && parsedValue !== null && price ? parsedValue / price : null;
  const duplicate = Boolean(
    account?.accountId && catalogAsset && occupied.has(`${account.accountId}:${catalogAsset.id}`),
  );


  const derivedRows: AllocationRow[] =
    catalogAsset && catalogAsset.allocations.length > 0
      ? catalogAsset.allocations.map((allocation, index) => ({
          key: index,
          assetClass: allocation.assetClass,
          subclass: allocation.subclass,
          duration: allocation.duration,
          weight: formatWeight(allocation.weight),
          rate: rateText(allocation.ratePercent),
        }))
      : kind
        ? (fixedContract ? [fixedIncomeAllocation(fixedContract, appliedOn, maturity)] : kind === "treasury" && selectedTreasury ? [{ assetClass: "Renda Fixa", subclass: /IPCA|Renda|Educa/i.test(selectedTreasury.type) ? "IPCA" : /Selic|Reserva|IGPM/i.test(selectedTreasury.type) ? "Pós-fixado" : "Prefixado", duration: "Longo" }] : editing ? [defaultAllocation(kind, symbol)] : isMarketKind(kind) ? identity ? marketAllocation(identity) : [] : automaticAllocation(kind, symbol)).map((seed, key) => ({ key, ...seed, weight: "100", rate: fixedContract?.rate ?? "" }))
        : [{ key: 0, assetClass: "", subclass: "", duration: "", weight: "100", rate: "" }];
  const allocationRows = rows ?? derivedRows;
  const weightSum = allocationRows.reduce((total, row) => total + (parseLocaleNumber(row.weight) ?? 0), 0);


  const knownRow = (row: AllocationRow) =>
    classificationIssue(row) === null ||
    Boolean(
      editing?.allocations.some(
        (entry) => entry.assetClass === row.assetClass && entry.subclass === row.subclass && entry.duration === row.duration,
      ),
    );
  const rowsComplete = allocationRows.every(
    (row) =>
      row.assetClass.trim() &&
      row.subclass.trim() &&
      row.duration.trim() &&
      knownRow(row) &&
      (parseLocaleNumber(row.weight) ?? 0) > 0,
  );
  const balanced = (!editing && allocationRows.length === 0) || Math.abs(weightSum - 100) <= 0.01;


  const incomeType = editing ? (editing.quoteSymbol ? null : editing.assetType) : isNewAsset ? kind : null;
  const rowIndexer = (row: AllocationRow): AutoIncomeIndexer | null =>
    supportsAutoIncome(incomeType) ? indexerOfSubclass(row.subclass) : null;
  const incomeAvailable = allocationRows.some((row) => rowIndexer(row) !== null);
  const wantsAutoIncome = incomeAvailable && (fixedIncomeEntry || autoIncome);
  const rowRate = (row: AllocationRow) => (rowIndexer(row) && row.rate.trim() ? row.rate.trim() : null);

  const issues: Issue[] = [];
  const tradeDateLabel = kind === "treasury" ? "Purchase date" : "Trade date";
  const treasuryRate = normalizeLocaleNumberInput(contractedRate);
  const treasuryRateValid = treasuryRate !== null && /^-?\d+(?:\.\d{1,8})?$/.test(treasuryRate) && Number(treasuryRate) > -100 && Number(treasuryRate) <= 1000;
  const treasuryQuantityValid = parsedValue !== null && Math.abs(parsedValue * 100 - Math.round(parsedValue * 100)) < 1e-7;
  const validTradeDate = Boolean(purchaseDate) && purchaseDate <= latestPurchaseDay;
  const validMaturity = Boolean(maturity) && maturity > latestPurchaseDay && maturity > appliedOn;
  const validFixedRate = brazilianFixedIncomeSchema.shape.rate.safeParse(normalizeLocaleNumberInput(fiRate) ?? "").success &&
    (fiIndexer === "CDI" || (parseLocaleNumber(fiRate) ?? Infinity) <= 100);
  let tradeAmountIssue: string | null = null;
  if (purchaseEntry && parsedValue !== null && parsedValue > 0 && purchaseUnit !== null && purchaseUnit > 0 && purchaseFee !== null && purchaseFee >= 0) {
    const quantity = normalizeLocaleNumberInput(value)!;
    const enteredPrice = normalizeLocaleNumberInput(purchasePrice)!;
    try {
      if (kind === "treasury") {
        purchaseCost(quantity, treasuryUnitPriceFromTotal(enteredPrice, quantity), "0", 1, "BUY", enteredPrice);
      } else {
        purchaseCost(quantity, enteredPrice, normalizeLocaleNumberInput(commission)!, 1, side);
      }
    } catch (error) {
      tradeAmountIssue = error instanceof Error ? error.message : "Review the trade amounts.";
      issues.push({ tab: "ativo", message: tradeAmountIssue });
    }
  }

  if (fixedIncomeEntry && maturity && !validMaturity) issues.push({ tab: "ativo", message: "Choose a maturity date in the future." });
  if (purchaseEntry && !validTradeDate) issues.push({ tab: "ativo", message: "Choose a transaction date on or before today." });

  const fixedQuantityValid = Boolean(fixedContract?.purchaseQuantity) && brazilianFixedIncomeSchema.shape.purchaseQuantity.safeParse(fixedContract?.purchaseQuantity).success;
  if (fixedIncomeEntry && !fixedQuantityValid) issues.push({ tab: "ativo", message: "Enter a positive quantity with up to eight decimal places." });
  if (fixedIncomeEntry && (!fiIssuer.trim() || fiIssuer.trim().length > 40 || !appliedOn || !maturity || maturity <= appliedOn || appliedOn > latestPurchaseDay || !validFixedRate || !brazilianFixedIncomeSchema.safeParse({ ...fixedContract, purchaseQuantity: undefined }).success || parsedValue === null || parsedValue <= 0)) issues.push({ tab: "ativo", message: "Enter the issuer, invested amount, purchase date, maturity and contracted rate." });
  if (purchaseEntry && (purchaseUnit === null || purchaseUnit <= 0 || purchaseFee === null || purchaseFee < 0 || !purchaseDate || !tradeCurrency || parsedValue === null || parsedValue <= 0)) {
    issues.push({ tab: "ativo", message: kind === "treasury" ? "Enter the total invested, a positive quantity and purchase date." : "Enter the execution price, a positive quantity, commission (zero if none) and trade date." });
  }

  if (purchaseEntry && kind === "treasury" && (!selectedTreasury || !treasuryRateValid || !treasuryQuantityValid)) issues.push({ tab: "ativo", message: "Choose a security, enter the contracted annual rate and use quantities in increments of 0.01." });
  if (purchaseEntry && side === "SELL" && !catalogAsset) issues.push({ tab: "ativo", message: "You must own this asset before selling it." });
  if (!editing) {
    if (!kind) {
      issues.push({ tab: "geral", message: "Choose the asset type." });
    }
  }
  if (!typedName) {
    issues.push({ tab: editing ? "geral" : "ativo", message: "Enter the asset name." });
  }
  if (!editing && (parsedValue === null || parsedValue < 0)) {
    issues.push({
      tab: "ativo",
      message: !editing && !kind ? "Enter the quantity or balance." : quoted && quoteSymbol !== USD_SYMBOL ? "Enter the quantity." : "Enter the balance.",
    });
  }
  if (duplicate && !purchaseEntry) {
    issues.push({ tab: "ativo", message: "This asset already has a position in your portfolio." });
  }
  if (!editing && kind) {
    if (tickerIssue && !catalogAsset) {
      issues.push({ tab: "ativo", message: tickerIssue });
    }
    if (needsManualPrice && (manualPriceValue === null || manualPriceValue <= 0)) {
      issues.push({ tab: "ativo", message: treasury ? "Enter the security price in BRL." : "Enter the quote in BRL." });
    }
    if (officialTreasuryPrice !== null && manualPrice.trim() !== "" && !ownTreasuryPrice) {
      issues.push({ tab: "ativo", message: "Enter a valid security price or leave blank to use the official price." });
    }
    if (missingQuoteSymbol && !purchaseEntry) {
      issues.push({
        tab: "ativo",
        message: `No quote exists for ${missingQuoteSymbol} in this reporting month. Enter it on the Quotes page first.`,
      });
    }
  }
  if (!rowsComplete) {
    issues.push({ tab: "ativo", message: "Choose a class, subclass and redemption term from the list and enter each allocation weight." });
  } else if (!balanced) {
    issues.push({ tab: "ativo", message: `The allocation adds up to ${formatWeight(weightSum)}%; it must total 100%.` });
  }

  const badRate = allocationRows.findIndex((row) => {
    const rate = rowRate(row);
    return rate !== null && !((parseLocaleNumber(rate) ?? 0) > 0);
  });

  if (badRate >= 0) {
    issues.push({ tab: "ativo", message: `Review the rate of return for classification ${badRate + 1}.` });
  } else if (wantsAutoIncome && allocationRows.some((row) => !rowIndexer(row))) {
    issues.push({
      tab: "ativo",
      message: "With automatic accrual, every classification must be floating-rate or fixed-rate.",
    });
  } else if (wantsAutoIncome && allocationRows.some((row) => !rowRate(row))) {
    issues.push({ tab: "ativo", message: "Enter the rate of return to calculate accrual automatically." });
  }
  if (wantsAutoIncome && !editing && !appliedOn) {
    issues.push({ tab: "ativo", message: "Enter the investment date." });
  }

  if (cashEntry && (!appliedOn || appliedOn > latestPurchaseDay)) issues.push({ tab: "ativo", message: "Enter a balance date no later than today." });

  const tabsWithIssues = new Set(issues.map((issue) => issue.tab));
  const visibleIssue = (showIssues || !editing) ? (issues.find((issue) => issue.tab === tab) ?? issues[0] ?? null) : null;

  const submit = () => {
    setError(null);

    if (issues.length > 0) {
      setShowIssues(true);
      if (!tabsWithIssues.has(tab)) {
        setTab(issues[0].tab);
      }
      return;
    }

    const income = supportsAutoIncome(incomeType) ? { autoIncome: wantsAutoIncome } : {};
    const allocations = allocationRows.map((row) => ({
      assetClass: row.assetClass.trim(),
      subclass: row.subclass.trim(),
      duration: row.duration.trim(),
      weightPercent: row.weight.trim().replace(",", "."),
      ratePercent: editing ? normalizeLocaleNumberInput(row.rate) : rowRate(row),
    }));

    startSaving(async () => {
      let result: EditActionResult;

      if (editing) {
        result = await editPositionAction({
          monthId: month.id,
          edit: {
            positionId: editing.id,
            strategy: strategy || null,
            allocations,
            asset: {
              name: typedName,
              maturityDate,
              ...(assetType ? { assetType } : {}),
              ...(assetType === "fixed-income" && reviewProduct ? { displayProduct: reviewProduct } : {}),
              ...income,
            },
          },
        });
      } else if (kind && account) {
        result = await addPositionAction({
          monthId: month.id,
          addition: {
            ...account,
            ...(catalogAsset
              ? { assetId: catalogAsset.id }
              : {
                  newAsset: {
                    name: typedName,
                    kind,
                    ticker: symbol,
                    maturityDate,
                    quoteCheckToken:
                      response?.status === "found" || response?.status === "unavailable" ? response.token : null,
                    manualPriceBrl: needsManualPrice || ownTreasuryPrice ? manualPrice.trim() : null,
                    ...income,
                    ...(wantsAutoIncome || cashEntry ? { appliedOn } : {}),
                    ...(cashEntry ? { cashAccount: true, autoIncome: false } : {}),
                    ...(fixedContract ? { fixedIncomeContract: fixedContract } : {}),
                  },
                }),
            value: purchaseEntry || fixedIncomeEntry ? normalizeLocaleNumberInput(value) ?? value.trim() : value.trim(),
            ...(purchaseEntry && tradeCurrency && purchaseUnit !== null && purchaseFee !== null ? { purchase: { side, price: kind === "treasury" ? "1" : normalizeLocaleNumberInput(purchasePrice)!, ...(kind === "treasury" ? { amountInvested: normalizeLocaleNumberInput(purchasePrice)! } : {}), commission: kind === "treasury" ? "0" : normalizeLocaleNumberInput(commission)!, currency: tradeCurrency, occurredOn: purchaseDate, ...(kind === "treasury" ? { contractedRate: normalizeLocaleNumberInput(contractedRate)! } : {}) } } : {}),
            ...(amountMode ? { valueKind: "amount" as const } : {}),
            initialKind,
            strategy: strategy || null,
            allocations,
          },
        });
      } else {
        return;
      }

      if (result.ok) {
        onSaved(result);
      } else {
        if (!editing && /Ticker verification for .* has expired/i.test(result.message)) {
          check.refresh();
          setTab("ativo");
          setError("Verification expired. We are refreshing the quote; review the details and continue. Your entries have been preserved.");
        } else setError(result.message);
      }
    });
  };

  const market = !editing && definition?.ticker === "market";
  const baseCurrency = editing?.baseCurrency ?? catalogAsset?.baseCurrency ?? identity?.currency ?? (kind && !isMarketKind(kind) ? baseCurrencyOf(kind, symbol) : null);
  const canEditMaturity = !treasuryMaturity && kind !== "treasury" && (editing ? allowsMaturityOf(editing) : Boolean(definition?.allowsMaturity));


  const fieldFeedback: Record<string, FieldFeedback> = {};
  const requireField = (label: string, valid: boolean) => { fieldFeedback[label] = { valid }; };
  requireField("Asset type", Boolean(editing ? assetType : category));
  if (groupedKind) requireField(kindLabel, Boolean(kind));
  if (category === "savings") {
    requireField("Country", Boolean(savingsCountry));
    if (savingsCountry) requireField("Savings Product", Boolean(savingsProduct));
  }
  if (editing) requireField("Asset name", Boolean(typedName));
  if (!editing && kind && !delegatedEntry) {
    if (fixedIncomeEntry) {
      requireField("Issuer", Boolean(fiIssuer.trim()) && fiIssuer.trim().length <= 40);
      requireField("Quantity Purchased", fixedQuantityValid);
      requireField("Amount invested", parsedValue !== null && parsedValue > 0);
      requireField("Purchase date", Boolean(appliedOn) && appliedOn <= latestPurchaseDay);
      requireField("Maturity date", validMaturity);
      requireField(fiIndexer === "CDI" ? "Percentage of CDI" : fiIndexer === "IPCA" ? "Annual yield above IPCA" : "Annual yield", validFixedRate);
    } else if (purchaseEntry) {
      requireField(kind === "treasury" ? "Tesouro Direto security" : "Ticker", Boolean(symbol) && !tickerIssue);
      requireField(kind === "treasury" ? "Titles Purchased" : "Quantity", parsedValue !== null && parsedValue > 0 && (kind !== "treasury" || treasuryQuantityValid));
      requireField(kind === "treasury" ? "Total Invested" : side === "SELL" ? "Sale price" : "Purchase price", purchaseUnit !== null && purchaseUnit > 0);
      requireField(tradeDateLabel, validTradeDate);
      if (kind === "treasury") requireField(treasuryYieldLabel(selectedTreasury?.indexer), treasuryRateValid);
      else requireField("Commission", purchaseFee !== null && purchaseFee >= 0);
      if (needsManualPrice) requireField("Quote in BRL", manualPriceValue !== null && manualPriceValue > 0);
    } else {
      requireField("Asset name", Boolean(typedName));
      requireField(valueLabel, parsedValue !== null && parsedValue >= 0);
    }
  }
  const remainingFields = Object.entries(fieldFeedback).filter(([, state]) => !state.valid).map(([label]) => label);
  const activeIssues = delegatedEntry ? bondIssues : remainingFields;
  const ready = delegatedEntry ? bondIssues.length === 0 : issues.length === 0;

  return (
    <FieldFeedbackProvider fields={fieldFeedback}>
      <header className="flex items-start gap-4 border-b border-border/70 px-5 pt-5 pb-4 sm:px-6">
        <div className="min-w-0">
          <Dialog.Title className="truncate text-base font-semibold tracking-[-0.02em]">
            {editing ? tr("Edit {0}", {"0": String(editing.assetName)}) : cashEntry ? tr("Cash") : purchaseEntry ? kind === "treasury" ? tr("Add purchase") : tr("Record trade") : tr("Add position")}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-xs leading-5 text-muted-foreground">
            {editing ? tr(englishLabel(month.label)) : cashEntry ? tr("Record a deposit, withdrawal or currency exchange.") : tr("{0} · enter the position details and save.", {"0": String(englishLabel(month.label))})}
          </Dialog.Description>
        </div>
        <Dialog.Close
          aria-label={tr("Close")}
          className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <XIcon aria-hidden="true" size={14} weight="bold" />
        </Dialog.Close>
      </header>
      {!editing ? <div className="mx-5 mt-3 shrink-0 sm:mx-6"><CashBalanceSummary balances={cashBalances}/></div> : null}

      <Tabs.Root value={tab} onValueChange={(next) => setTab(next as TabKey)} className="flex min-h-0 flex-1 flex-col">
        {editing ? <Tabs.List
          aria-label={tr("Position sections")}
          className="relative mx-5 mt-4 grid shrink-0 grid-cols-3 rounded-xl border border-border bg-background/40 p-1 sm:mx-6"
        >
          <Tabs.Indicator className="absolute top-1 bottom-1 left-[var(--active-tab-left)] w-[var(--active-tab-width)] rounded-lg bg-white/[0.07] transition-[left,width] duration-200 ease-out" />
          {TABS.map((entry) => {
            const locked = entry.key !== "geral" && !editing && kind === null;

            return (
              <Tabs.Tab
                key={entry.key}
                value={entry.key}
                disabled={locked}
                title={locked ? "Choose the asset type in the General tab to enable this." : undefined}
                data-locked={locked ? "" : undefined}
                className="relative z-10 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-active:text-foreground data-disabled:cursor-not-allowed data-disabled:text-muted-foreground/50 data-disabled:hover:text-muted-foreground/50"
              >
                {locked ? (
                  <LockSimpleIcon aria-hidden="true" size={12} weight="bold" className="shrink-0" />
                ) : null}
                {tr(englishLabel(entry.label))}
                {showIssues && !locked && tabsWithIssues.has(entry.key) ? (
                  <span aria-label={tr("with pending items")} className="size-1.5 rounded-full bg-warning-foreground" />
                ) : null}
              </Tabs.Tab>
            );
          })}
        </Tabs.List> : null}

        {!editing && !cashEntry && catalogAsset ? (
          <div className="mx-5 mt-3 sm:mx-6" data-asset-existing="">
            <StatusLine tone="success">
              {tr("Existing asset found. Its saved classification will be used.")}
            </StatusLine>
          </div>
        ) : null}


        <div className="min-h-[min(19rem,40dvh)] flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
          <PositionSection single={!editing} value="geral" className="space-y-4 outline-none">
            {editing ? (
              <div className="grid gap-3">
                <Field label={tr("Asset type")}>
                  <Picker
                    aria-label={tr("Asset type")}
                    options={ASSET_TYPES.filter((entry) => !["brl-cash", "usd-balance", "eur-balance"].includes(entry) || entry === editing.assetType).map((entry) => ({ value: entry, label: ASSET_TYPE_LABELS[entry] }))}
                    value={assetType}
                    onValueChange={(next) => { setAssetType(next as AssetType); setReviewProduct(null); }}
                  />
                </Field>
                {assetType === "fixed-income" ? <Field label={tr("Product")}><Picker aria-label={tr("Debt product")} value={reviewProduct} options={LEGACY_DEBT_PRODUCTS.map((value) => ({ value, label: value }))} onValueChange={setReviewProduct} placeholder={tr("Select the product from your statement")} /></Field> : null}
              </div>
            ) : (
              <div className="grid gap-3">
                <Field label={tr("Asset type")}>
                  <Picker
                    aria-label={tr("Asset type")}
                    options={POSITION_CATEGORIES.filter(entry => entry.value !== "cash")}
                    value={category}
                    onValueChange={(value) => {
                      const next = value as PositionCategory;
                      if (category === next) return;
                      setCategory(next);
                      setFixedGroup(null);
                      setGovernmentCountry(null);
                      setSavingsCountry(null);
                      setSavingsProductId(null);
                      chooseKind(next === "cash" ? "usd-balance" : next === "crypto" ? next : null);
                    }}
                    placeholder={tr("Choose the type")}
                  />
                </Field>
                {category === "fixed" ? <Field label={tr("Country / Region")}><Picker aria-label={tr("Fixed income country")} options={FIXED_INCOME_REGIONS.map(value=>({value,label:value}))} value={governmentCountry} placeholder={tr("Choose the country or region")} onValueChange={country=>{setGovernmentCountry(country);setFixedGroup(null);chooseKind(null);}} /></Field> : null}
                {category === "fixed" && governmentCountry ? <Field label={tr("Fixed Income Type")}><Picker aria-label={tr("Fixed Income Type")} options={fixedIncomeProducts(governmentCountry)} value={fixedGroup} placeholder={tr("Choose the fixed income type")} onValueChange={value=>{setFixedGroup(value as FixedIncomeGroup);chooseKind(value==='deposits'?'fixed-income':value==='government'&&governmentCountry==='Brazil'?'treasury':'international-bond');}} /></Field> : null}
                {category === "cash" ? <Field label={tr("Currency")}><Picker aria-label={tr("Cash currency")} value={kind} options={[{ value: "usd-balance", label: "USD · US Dollar" }, { value: "eur-balance", label: "EUR · Euro" }, { value: "brl-cash", label: "BRL · Brazilian Real" }]} onValueChange={value => chooseKind(value as AssetKind)} /></Field> : null}
                {groupedKind ? (
                  <Field label={kindLabel}>
                    <Picker aria-label={kindLabel} options={CATEGORY_KINDS[category].map(kindOption)}
                      value={kind} onValueChange={value => chooseKind(value as AssetKind)} placeholder={tr("Choose the {0}", {"0": String(kindLabel.toLowerCase())})} />
                  </Field>
                ) : null}
                {category === "savings" ? (
                  <Field label={tr("Country")}>
                    <Picker aria-label={tr("Country")} options={SAVINGS_COUNTRIES} value={savingsCountry} placeholder={tr("Choose the country")}
                      onValueChange={country => {
                        if (country === savingsCountry) return;
                        setSavingsCountry(country);
                        setSavingsProductId(null);
                        chooseKind(null);
                      }} />
                  </Field>
                ) : null}
                {category === "savings" && savingsCountry ? (
                  <Field label={tr("Savings Product")}>
                    <Picker aria-label={tr("Savings Product")}
                      options={SAVINGS_PRODUCTS.filter(product => product.country === savingsCountry).map(({ value, label, currency }) => ({ value, label, hint: currency }))}
                      value={savingsProductId} placeholder={tr("Choose the savings product")} onValueChange={value => {
                        if (value === savingsProductId) return;
                        setBondIssues(["Savings details"]);
                        setSavingsProductId(value);
                        chooseKind("savings");
                      }} />
                  </Field>
                ) : null}

              </div>
            )}

            {editing ? <>
            <Field label={tr("Asset name")}>
              <input
                aria-label={tr("Asset name")}
                value={assetName}
                onChange={(event) => setAssetName(event.target.value)}
                autoComplete="off"
                placeholder={market ? "For example, ETF - VOO" : "For example, Bank X CDB 110%"}
                className={inputClass}
              />
            </Field>
            {editing ? (
              <p className="-mt-1.5 text-[11px] text-muted-foreground">{tr("The asset type and name apply to every month.")}</p>
            ) : null}

            </> : null}
            <div className="grid grid-cols-2 gap-3">
              {editing ? <ReadOnly label={valueLabel} value={value} mono /> : null}

            </div>
            {editing ? <p className="-mt-1.5 text-[11px] text-muted-foreground" data-testid="position-form-value-hint">{tr("Use Transactions to change the quantity or balance.")}</p> : null}

          </PositionSection>

          {cashEntry ? <CashMovementForm key={kind} currency={baseCurrencyOf(kind!, null) as CashCurrency} formId={bondFormId} onSaved={onSaved} onPendingChange={setBondSaving} onValidationChange={setBondIssues} /> : savingsEntry && savingsProduct ? <SavingsForm key={savingsProduct.value} currency={savingsProduct.currency} defaultName={savingsProduct.label} formId={bondFormId} onSaved={onSaved} onPendingChange={setBondSaving} onValidationChange={setBondIssues} /> : bondEntry ? <InternationalBondForm key={fixedGroup==='government'?governmentCountry:'bonds'} governmentCountry={fixedGroup==='government'?governmentCountry??undefined:undefined} defaultIssuerCountry={governmentCountry??undefined} formId={bondFormId} month={month} account={account} onSaved={onSaved} onPendingChange={setBondSaving} onValidationChange={setBondIssues} /> : <>
          <PositionSection single={!editing} value="ativo" className="space-y-4 outline-none">
            {!editing ? <SectionHeading title={fixedIncomeEntry ? "Investment details" : kind === "treasury" ? "Purchase details" : purchaseEntry ? "Trade details" : "Enter the asset and current balance"} description={cashEntry || fixedIncomeEntry || kind === "treasury" ? null : purchaseEntry ? "Record a buy or sell. Commission is included in your gains." : "The quote is verified automatically. Then enter the quantity or balance for this position."} /> : null}
            {!editing && !kind ? (
              <p className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-xs text-muted-foreground">{category ? tr("Complete the selection above.") : tr("Choose the asset type above.")}
              </p>
            ) : (
              <>
                {editing ? (
                  <div className="grid grid-cols-2 gap-3">
                    <ReadOnly label={tr("Ticker")} value={editing.ticker ?? "No ticker · balance"} mono />
                    <ReadOnly label={tr("Base currency")} value={editing.baseCurrency} mono />
                    {editing.unitPriceBrl !== null ? (
                      <ReadOnly label={tr("Quote for {0}", {"0": String(englishLabel(month.label))})} value={formatPriceBrl(editing.unitPriceBrl)} mono />
                    ) : null}
                  </div>
                ) : null}

                {market && kind ? (
                  <>
                    {kind === "treasury" ? (
                      <Field label={tr("Tesouro Direto security")}>
                        <TreasuryPicker value={symbol} onSelect={(bond) => {
                          setSelectedTreasury(bond); setCommission("0");
                          setPurchasePrice(""); setContractedRate(""); setValue("");
                          setTickerText(bond.symbol);
                          setMaturity(bond.maturityDate);
                          setAssetName(bond.name);
                        }} />
                      </Field>
                    ) : <Field label={tr("Ticker")}>
                      <input
                        aria-label={tr("Ticker")}
                        value={tickerText}
                        onChange={(event) => setTickerText(event.target.value.toUpperCase())}
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={kind === "crypto" ? "ETH" : kind === "eu-market" ? "UETW" : kind.startsWith("br") ? "GPCA11" : "VOO"}
                        className={cn(inputClass, "font-mono uppercase")}
                      />
                    </Field>}
                    <TickerStatus
                      kind={kind}
                      text={tickerText}
                      symbol={kind === "eu-market" ? tickerText.trim() || null : symbol}
                      check={check}
                      monthLabel={month.label}
                      isCurrent={month.isCurrent}
                    />
                    {purchaseEntry && kind !== "treasury" && response?.status === "found" && tradeCurrency && priceNative !== null ? <p className="font-mono text-sm text-muted-foreground">{tr("Market price") + " "}{formatCurrency(priceNative, tradeCurrency, false, kind === "crypto" ? 8 : 2)}</p> : null}
                    {response?.status === "matches" ? <Field label={tr("Matching listings")}>
                      <div className="space-y-2" aria-label={tr("Matching European listings")}>
                        {response.listings.map((listing) => <button key={listing.symbol} type="button"
                          aria-label={`${listing.symbol} · ${listing.exchange} · ${listing.currency ?? "Currency unavailable"} · ${listing.name}`}
                          disabled={!listing.currency || !["EUR", "USD", "BRL"].includes(listing.currency)}
                          className="w-full rounded-xl border border-border p-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                          onClick={() => setTickerText(listing.symbol)}>
                          <span className="block font-semibold">{listing.symbol} · {listing.exchange} · {listing.currency ?? tr("Currency unavailable")}</span>
                          <span className="block text-sm text-muted-foreground">{listing.name}</span>
                        </button>)}
                      </div>
                    </Field> : null}
                    {coins && coins.length > 1 && symbol ? (
                      <Field label={tr("Currency · {0} with symbol {1}", {"0": String(coins.length), "1": String(symbol)})}>
                        <Picker
                          aria-label={tr("CoinGecko coin")}
                          translateLabels={false} options={coins.map((coin) => ({ value: coin.id, label: coin.name, hint: coin.id }))}
                          value={chosenCoinId ?? checkedCoinId ?? coins[0].id}
                          onValueChange={(id) => setCoinChoice({ symbol, id })}
                        />
                      </Field>
                    ) : null}
                    {showPriceField ? (
                      <div className="space-y-1.5">
                        <Field label={treasury ? "Security price (BRL)" : "Quote in BRL"}>
                          <input
                            aria-label={treasury ? "Security price" : "Quote in BRL"}
                            inputMode="decimal"
                            value={manualPrice}
                            onChange={(event) => setManualPrice(event.target.value)}
                            placeholder={officialTreasuryPrice !== null ? formatNumberText(officialTreasuryPrice) : "0,00"}
                            className={cn(
                              inputClass,
                              "text-right font-mono",
                              manualPrice.trim() !== "" && (manualPriceValue === null || manualPriceValue <= 0) && "border-destructive",
                            )}
                          />
                        </Field>
                        {officialTreasuryPrice !== null ? (
                          <p className="text-[11px] leading-5 text-muted-foreground" data-testid="treasury-price-hint">
                            {ownTreasuryPrice
                              ? tr("Your price applies only to your portfolio this month. The official price is {0}.", {"0": String(formatPriceBrl(officialTreasuryPrice))})
                              : tr("Official price: {0}. Leave blank to use it or enter your own price.", {"0": String(formatPriceBrl(officialTreasuryPrice))})}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}

                {!editing && !automaticName && !fixedIncomeEntry && !cashEntry ? <Field label={tr("Asset name")}><input aria-label={tr("Asset name")} value={assetName} onChange={(event) => setAssetName(event.target.value)} autoComplete="off" placeholder={tr("For example, Bank X CDB")} className={inputClass} /></Field> : null}
                {!editing && kind && !fixedIncomeEntry && (identity || automaticName && typedName) ? <div aria-label={tr("Identified asset")} className="rounded-xl border border-border bg-muted/20 px-4 py-3">
                  {typedName ? <p className="font-medium">{typedName.replace(/^ETF\s*[-–:]\s*/i, "")}</p> : null}
                  <p className="mt-1 text-sm text-muted-foreground">{[...new Set([productType(identity?.assetType ?? kind, identity?.exposure === "real-estate" && kind === "br-market" ? "FII" : identity?.instrumentType, null, null, allocationRows[0]?.subclass), ...new Set(allocationRows.map(row => englishLabel(row.assetClass)))])].filter(value => Boolean(value) && value.toLowerCase() !== typedName.replace(/^ETF\s*[-–:]\s*/i, "").toLowerCase()).join(" · ")}</p>
                </div> : null}
                {identity && !identity.exposure ? <p role="alert" className="text-sm text-destructive">{tr("This fund cannot be added until its asset class has been identified.")}</p> : null}
                {fixedIncomeEntry ? <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={tr("Product")}><Picker aria-label={tr("Fixed-income product")} searchable={false} value={fiProduct} options={LEGACY_DEBT_PRODUCTS.map((value) => ({ value, label: value }))} onValueChange={(value) => setFiProduct(value as typeof fiProduct)} /></Field>
                    <Field label={tr("Issuer")}><input aria-label={tr("Issuer")} value={fiIssuer} onChange={(event) => setFiIssuer(event.target.value)} maxLength={40} placeholder={tr("Itaú")} className={inputClass} /></Field>
                    <Field label={tr("Quantity Purchased")}><input aria-label={tr("Quantity Purchased")} inputMode="decimal" value={fiQuantity} onChange={(event) => setFiQuantity(event.target.value)} className={inputClass} /></Field>
                    <Field label={tr("Amount invested (BRL)")}><input aria-label={tr("Amount invested")} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} placeholder="10000.00" className={inputClass} /></Field>
                    <Field label={tr("Purchase date")}><DatePicker aria-label={tr("Purchase date")} value={appliedOn} onChange={setAppliedOn} max={latestPurchaseDay} /></Field>
                    <Field label={tr("Maturity date")}><DatePicker aria-label={tr("Maturity date")} value={maturity} onChange={setMaturity} min={firstFutureDay} /></Field>
                    <Field label={tr("Return type")}><Picker aria-label={tr("Return type")} searchable={false} value={fiIndexer} options={[{ value: "CDI", label: "Floating Rate · CDI" }, { value: "PRE", label: "Fixed Rate" }, { value: "IPCA", label: "Inflation Linked · IPCA+" }]} onValueChange={(value) => { setFiIndexer(value as typeof fiIndexer); setFiRate(""); }} /></Field>
                    <Field label={fiIndexer === "CDI" ? "Percentage of CDI (%)" : fiIndexer === "IPCA" ? "Annual yield above IPCA (%)" : "Annual yield (%)"}><input aria-label={tr("Contracted rate")} inputMode="decimal" value={fiRate} onChange={(event) => setFiRate(event.target.value)} placeholder={fiIndexer === "CDI" ? "105" : fiIndexer === "IPCA" ? "6.50" : "12.50"} className={inputClass} /></Field>

                  </div>

                </> : null}
                {purchaseEntry ? <>
                  {kind !== "treasury" ? <div role="group" aria-label={tr("Trade side")} className="flex gap-2">
                    {(["BUY", "SELL"] as const).map((next) => <Button key={next} type="button" variant={side === next ? "default" : "outline"} aria-pressed={side === next} onClick={() => setSide(next)}>{next === "BUY" ? tr("Buy") : tr("Sell")}</Button>)}
                  </div> : null}
                  {kind === "treasury" ? <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label={tr("Purchase date")}><DatePicker aria-label={tr("Purchase date")} value={purchaseDate} onChange={(day) => { if (day === purchaseDate) return; setPurchaseDate(day); setContractedRate(""); }} max={latestPurchaseDay} /></Field>
                      <Field label={tr("Titles Purchased")}><input aria-label={tr("Quantity")} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} placeholder="10.60" className={inputClass} /></Field>
                      <Field label={tr("Total Invested (BRL)")}><input aria-label={tr("Total invested")} inputMode="decimal" value={purchasePrice} onChange={(event) => setPurchasePrice(event.target.value)} placeholder="10000.00" className={inputClass} /></Field>
                      <Field label={treasuryYieldLabel(selectedTreasury?.indexer)}><input aria-label={tr("Contracted annual rate")} inputMode="decimal" value={contractedRate} onChange={(event) => setContractedRate(event.target.value)} placeholder="7.23" className={inputClass} /></Field>
                    </div>
                  </> : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={tr("{0} price ({1})", {"0": String(side === "SELL" ? "Sale" : "Purchase"), "1": String(tradeCurrency ?? "…")})}><input aria-label={side === "SELL" ? "Sale price" : "Purchase price"} inputMode="decimal" value={purchasePrice} onChange={(event) => setPurchasePrice(event.target.value)} placeholder="0.00" className={inputClass} /></Field>
                    <Field label={tr("Quantity")}><input aria-label={tr("Quantity")} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} placeholder="10.60" className={inputClass} /></Field>
                    <Field label={tr("Commission ({0})", {"0": String(tradeCurrency ?? "…")})}><input aria-label={tr("Commission")} inputMode="decimal" value={commission} onChange={(event) => setCommission(event.target.value)} className={inputClass} /></Field>
                    <Field label={tr("Trade date")}><DatePicker aria-label={tr("Trade date")} value={purchaseDate} onChange={setPurchaseDate} max={latestPurchaseDay} /></Field>
                  </div>}
                </> : null}
                {kind === "treasury" ? <>
                  {selectedTreasury ? <details className="rounded-xl border border-border p-3 text-sm"><summary className="cursor-pointer text-muted-foreground">{tr("Security details")}</summary><div className="mt-3 flex flex-col gap-4">
                    <ReadOnly label={tr("Purchase price at quote date")} value={selectedTreasury.purchasePrice ? formatPriceBrl(selectedTreasury.purchasePrice) : "Unavailable"} />
                    <ReadOnly label={tr("Gross redemption price at quote date")} value={formatPriceBrl(selectedTreasury.valueBrl)} />
                    <ReadOnly label={tr("Annual rate at quote date")} value={selectedTreasury.offered === false ? "No longer offered for purchase" : `${treasuryIndexerLabel(selectedTreasury.indexer)} ${selectedTreasury.purchaseRate ?? "—"}%`} />
                    {selectedTreasury.paymentType === "M" ? <ReadOnly label={tr("Income starts")} value={String(selectedTreasury.targetYear)} /> : null}
                    <ReadOnly label={tr("Final payment date")} value={selectedTreasury.maturityDate.split("-").reverse().join("/")} />
                    {selectedTreasury.isin ? <ReadOnly label={tr("ISIN")} value={selectedTreasury.isin} mono /> : null}
                    <ReadOnly label={tr("Quote date")} value={selectedTreasury.quoteDate.split("-").reverse().join("/")} />
                  </div></details> : null}
                </> : null}

                {purchaseEntry && kind !== "crypto" && identity ? <details key={verificationEpoch} className="rounded-xl border border-border p-3 text-sm">
                  <summary className="cursor-pointer text-muted-foreground">{tr("Details")}</summary>
                  <div className="mt-3 flex flex-col gap-4">
                    {identity ? <>
                      <ReadOnly label={tr("Exchange")} value={`${identity.exchange} · ${identity.currency}`} />
                      {identity.isin ? <ReadOnly label={tr("ISIN")} value={identity.isin} mono /> : null}
                      {identity.source.startsWith("https://") ? <a href={identity.source} target="_blank" rel="noreferrer" className="text-xs text-primary underline underline-offset-4">{tr("Fund information")}</a> : null}
                    </> : null}
                    {response?.status === "found" ? <p className="text-xs text-muted-foreground">{tr("Quote:") + " "}{response.quoteDate} · {providerLabel(response.provider)}</p> : null}
                  </div>
                </details> : null}
                {!editing ? <div className="space-y-3 border-t border-border/60 pt-4">
                  {treasury && !purchaseEntry ? (
                    <Field label={tr("Enter the position using")}>
                      <Picker
                        aria-label={tr("Enter the position using")}
                        options={[
                          { value: "quantity", label: "Number of securities" },
                          { value: "amount", label: "Position value (BRL)", hint: "account balance" },
                        ]}
                        value={valueKind}
                        onValueChange={(next) => setValueKind(next as "quantity" | "amount")}
                      />
                    </Field>
                  ) : null}
                  {cashEntry ? <Field label={tr("Balance date")}><DatePicker aria-label={tr("Balance date")} value={appliedOn} onChange={setAppliedOn} max={latestPurchaseDay} /></Field> : null}
                  {!purchaseEntry && !fixedIncomeEntry ? <Field label={valueLabel}><input aria-label={valueLabel} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className={cn(inputClass, cashEntry ? "text-left font-mono" : "text-right font-mono")} /></Field> : null}
                  {cashEntry && parsedValue !== null && baseCurrency ? <p className="font-mono text-sm text-primary" data-testid="cash-balance-total">{formatCurrency(parsedValue, baseCurrency as "USD" | "EUR" | "BRL")}</p> : purchaseEntry && tradeCurrency && parsedValue !== null && purchaseUnit !== null && purchaseFee !== null ? <p className="font-mono text-sm text-primary" data-testid="purchase-total">{side === "SELL" ? tr("Net proceeds") : kind === "treasury" ? tr("Total invested") : tr("Total cost")} {formatCurrency((parsedValue * purchaseUnit) + (side === "SELL" ? -purchaseFee : purchaseFee), tradeCurrency)} {kind !== "treasury" ? <span className="text-xs text-muted-foreground">{side === "SELL" ? tr("after commission") : tr("including commission")}</span> : null}</p> : !purchaseEntry && impliedQuantity !== null ? (
                    <p className="font-mono text-sm text-primary" data-testid="position-form-total">
                      {formatNumberText(impliedQuantity, 6)}{tr("securities") + " "}<span className="text-[11px] text-muted-foreground">{tr("at a price of") + " "}{formatPriceBrl(price ?? 0)}</span>
                    </p>
                  ) : !purchaseEntry && quoted && !amountMode && positionTotal !== null ? (
                    <p className="font-mono text-sm text-primary" data-testid="position-form-total">{formatBrl(positionTotal)} <span className="text-[11px] text-muted-foreground">{ownTreasuryPrice ? tr("using your price") : tr("using the verified quote")}</span></p>
                  ) : null}
                </div> : null}
                {!editing && !cashEntry && !purchaseEntry && !fixedIncomeEntry && baseCurrency ? <ReadOnly label={kind && isMarketKind(kind) ? "Trading currency" : "Base currency"} value={baseCurrency} mono /> : null}


                {canEditMaturity && !fixedIncomeEntry && true ? (
                  <Field label={tr("Maturity (optional)")}>
                    <DatePicker
                      aria-label={tr("Maturity")}
                      value={maturity}
                      min="2000-01-01"
                      max="2100-12-31"
                      onChange={setMaturity}
                      clearable
                    />
                  </Field>
                ) : null}
                {treasuryMaturity && !purchaseEntry ? <ReadOnly label={tr("Security maturity")} value={treasuryMaturity.split("-").reverse().join("/")} mono /> : null}

              </>
            )}
          </PositionSection>



          </>}
        </div>
      </Tabs.Root>


      <footer
        data-issue-count={delegatedEntry ? bondIssues.length : issues.length}
        className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/70 px-5 py-4 sm:px-6"
      >
        <div className="min-w-0 flex-1 basis-56" aria-live="polite">
          {error ? (
            <p role="alert" className="flex items-start gap-1.5 text-[11px] leading-snug text-destructive">
              <XCircleIcon aria-hidden="true" className="mt-px shrink-0" size={13} weight="fill" />
              {tr.error(error)}
            </p>
          ) : !editing ? (
            <div className="space-y-1.5" data-testid="position-form-progress">
              <p className={cn("flex items-center gap-1.5 text-[11px]", ready ? "text-primary" : "text-destructive")}>
                {ready ? <CheckCircleIcon aria-hidden="true" size={13} weight="fill" /> : <WarningCircleIcon aria-hidden="true" size={13} />}
                {ready ? tr("Ready to add") : activeIssues.length ? tr("{0} required {1} remaining", {"0": String(activeIssues.length), "1": String(activeIssues.length === 1 ? "field" : "fields")}) : tradeAmountIssue ?? visibleIssue?.message ?? tr("Review the details")}
              </p>
            </div>
          ) : visibleIssue ? (
            <p className="flex items-start gap-1.5 text-[11px] leading-snug text-warning-foreground" data-testid="position-form-issue">
              <WarningCircleIcon aria-hidden="true" className="mt-px shrink-0" size={13} weight="fill" />
              {tr(englishLabel(TABS.find((entry) => entry.key === visibleIssue.tab)?.label))}: {tr.error(visibleIssue.message)}
            </p>
          ) : null}
        </div>
        <div className="ml-auto flex gap-2">
          <Dialog.Close className={secondaryButtonClass} disabled={busy}>{tr("Cancel")}</Dialog.Close>
          <button type={delegatedEntry ? "submit" : "button"} form={delegatedEntry ? bondFormId : undefined} onClick={delegatedEntry ? undefined : submit} disabled={busy || (!editing && !ready) || Boolean(identity && !identity.exposure)} className={primaryButtonClass}>
            {busy ? <CircleNotchIcon aria-hidden="true" className="animate-spin" size={14} weight="bold" /> : null}
            {busy ? tr("Saving…") : editing || cashEntry ? tr("Save") : purchaseEntry ? kind === "treasury" ? tr("Add purchase") : tr("Record trade") : tr("Add position")}
          </button>
        </div>
      </footer>
    </FieldFeedbackProvider>
  );
}

function SectionHeading({ title, description }: { title: string; description: string | null }) {
 const tr = useT();

  return <div className="mb-4"><h2 className="text-base font-semibold">{tr(title)}</h2>{description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{tr(description)}</p> : null}</div>;
}

function PositionSection({ single, value, className, children }: { single: boolean; value: string; className?: string; children: ReactNode }) {
  return single ? <section className={cn("mb-5", className)}>{children}</section> : <Tabs.Panel value={value} className={className}>{children}</Tabs.Panel>;
}

function ReadOnly({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
 const tr = useT();

  return (
    <div>
      <span className="mb-1 block text-[10px] tracking-[0.08em] text-muted-foreground uppercase">{tr(englishLabel(label))}</span>
      <p
        className={cn(
          "flex h-9 items-center truncate rounded-lg border border-border/60 bg-white/[0.02] px-2.5 text-xs text-foreground/80",
          mono && "font-mono",
        )}
      >
        {value}
      </p>
    </div>
  );
}


function allowsMaturityOf(position: Pick<MonthPosition, "quoteSymbol">) {
  return !position.quoteSymbol || position.quoteSymbol === USD_SYMBOL;
}

function editableValue(position: MonthPosition) {
  return (position.quoteSymbol ? position.quantityText : position.totalBrl.toFixed(2));
}

function formatWeight(value: number) {
  return value.toLocaleString("en-GB", { maximumFractionDigits: 8, useGrouping: false });
}


type TickerCheckState = (
  | { state: "idle" }
  | { state: "checking" }
  | { state: "error"; retry: () => void }
  | { state: "done"; response: TickerCheckResponse }
) & { refresh: () => void };


function useTickerCheck(
  monthId: string,
  kind: AssetKind | null,
  symbol: string | null,
  coinId: string | null,
  epoch: number,
): TickerCheckState {
  const key = kind && symbol ? `${epoch}:${kind}:${symbol}:${coinId ?? ""}` : null;
  const [result, setResult] = useState<{ key: string; response: TickerCheckResponse | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key || !kind || !symbol) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/quotes/ticker-check", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ monthId, kind, ticker: symbol, ...(coinId ? { coinId } : {}) }),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = (await response.json().catch(() => null)) as TickerCheckResponse | null;
        if (!controller.signal.aborted) setResult({ key, response: payload && "status" in payload ? payload : null });
      } catch {
        if (!controller.signal.aborted) {
          setResult({ key, response: null });
        }
      }
    }, CHECK_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, kind, symbol, coinId, monthId, attempt]);

  const refresh = () => { setResult(null); setAttempt((value) => value + 1); };
  if (!key) {
    return { state: "idle", refresh };
  }

  if (result?.key !== key) {
    return { state: "checking", refresh };
  }

  if (!result.response) {
    return {
      state: "error",
      retry: refresh,
      refresh,
    };
  }

  return { state: "done", response: result.response, refresh };
}

function TickerStatus({
  kind,
  text,
  symbol,
  check,
  monthLabel,
  isCurrent,
}: {
  kind: AssetKind;
  text: string;
  symbol: string | null;
  check: TickerCheckState;
  monthLabel: string;
  isCurrent: boolean;
}) {
 const { formatPriceBrl } = useFormatters();

 const tr = useT();

  const provider = providerLabel(isMarketKind(kind) ? "yahoo" : ASSET_KIND_DEFINITIONS[kind].provider ?? "provider");
  let content: ReactNode;

  if (!text.trim()) {
    content = <StatusLine tone="muted">{tickerHint(kind)}</StatusLine>;

  } else if (!symbol && ASSET_KIND_DEFINITIONS[kind].provider === "yahoo" && /^[A-Z0-9]{1,4}$/.test(text.trim())) {

    content = <StatusLine tone="muted">{tr("Enter the complete ticker, such as PETR4 or GPCA11.")}</StatusLine>;
  } else if (!symbol) {
    content = <StatusLine tone="error">{tr("Invalid ticker for") + " "}{tr(englishLabel(ASSET_KIND_DEFINITIONS[kind].label))}.</StatusLine>;
  } else if (check.state === "checking" || check.state === "idle") {
    content = <StatusLine tone="checking">{kind === "treasury" ? tr("Verifying security…") : <>{tr("Verifying") + " "}{symbol} {" " + tr("with") + " "}{provider}…</>}</StatusLine>;
  } else if (check.state === "error") {
    content = (
      <StatusLine tone="warning">{tr("Could not verify the ticker right now.")}{" "}
        <button
          type="button"
          onClick={check.retry}
          className="inline-flex items-center gap-1 font-semibold underline-offset-2 outline-none hover:underline focus-visible:underline"
        >
          <ArrowClockwiseIcon aria-hidden="true" size={11} weight="bold" />{tr("Try again")}</button>
      </StatusLine>
    );
  } else {
    const response = check.response;

    switch (response.status) {
      case "matches":
        content = <StatusLine tone="muted">{tr("No unambiguous EUR listing was found. Check the trading currency and select your investment.")}</StatusLine>;
        break;
      case "found":
        if (isMarketKind(kind) || kind === "crypto" || kind === "treasury") {
          content = <StatusLine tone="success">{tr("Verified")}</StatusLine>;
          break;
        }
        content = (
          <StatusLine tone="success">
            {symbol} {" " + tr("found")}{response.name ? ` (${response.name})` : ""} {" " + tr("on") + " "}{providerLabel(response.provider)}:{" "}
            {formatPriceBrl(response.priceBrl)} · {response.quoteDate}.
            {isCurrent ? null : tr(" Enter the quote for {0}.", {"0": String(monthLabel)})}
          </StatusLine>
        );
        break;
      case "known":
        if (kind === "treasury") {
          content = <StatusLine tone="success">{tr("Verified")}</StatusLine>;
          break;
        }
        content = (
          <StatusLine tone="success">
            {symbol}{tr("already has a quote in this reporting month:") + " "}{formatPriceBrl(response.priceBrl)}.
          </StatusLine>
        );
        break;
      case "unavailable":
        content = (
          <StatusLine tone="warning">
            {providerLabel(response.provider)}{tr("unavailable:") + " "}{tr.error(response.message)}{tr("Enter a quote to save.")}</StatusLine>
        );
        break;
      case "not-found":
      case "conflict":
      case "invalid":
        content = <StatusLine tone="error">{tr.error(response.message)}</StatusLine>;
        break;
    }
  }

  return (
    <div aria-live="polite" data-ticker-status={check.state === "done" ? check.response.status : check.state}>
      {content}
    </div>
  );
}

function StatusLine({
  tone,
  children,
}: {
  tone: "muted" | "checking" | "success" | "warning" | "error";
  children: ReactNode;
}) {
  const icon =
    tone === "checking" ? (
      <CircleNotchIcon aria-hidden="true" className="mt-px shrink-0 animate-spin" size={13} weight="bold" />
    ) : tone === "success" ? (
      <CheckCircleIcon aria-hidden="true" className="mt-px shrink-0" size={13} weight="fill" />
    ) : tone === "warning" ? (
      <WarningCircleIcon aria-hidden="true" className="mt-px shrink-0" size={13} weight="fill" />
    ) : tone === "error" ? (
      <XCircleIcon aria-hidden="true" className="mt-px shrink-0" size={13} weight="fill" />
    ) : null;

  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-[11px] leading-snug",
        tone === "success" && "text-primary",
        tone === "warning" && "text-warning-foreground",
        tone === "error" && "text-destructive",
        (tone === "muted" || tone === "checking") && "text-muted-foreground",
      )}
    >
      {icon}
      <span>{children}</span>
    </p>
  );
}

const NUMBER_TEXT_FORMATS = new Map<number, Intl.NumberFormat>();


function formatNumberText(value: number, digits = 8) {
  let format = NUMBER_TEXT_FORMATS.get(digits);

  if (!format) {
    format = new Intl.NumberFormat("en-GB", { minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits });
    NUMBER_TEXT_FORMATS.set(digits, format);
  }

  return format.format(value);
}


function defaultAppliedOn() {
  return new Date().toISOString().slice(0, 10);
}
