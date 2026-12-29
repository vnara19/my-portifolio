"use client";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";


import { treasuryAccrued, type TreasuryMarket } from "../domain/us-treasury-market";
import { normalizeLocaleNumberInput } from "../presentation/portfolio-format";

import type { UsTreasuryPrice } from "@/modules/quotes/domain/us-treasury-prices";
import { useEffect, useState, useTransition } from "react";
import { addPositionAction, type EditActionResult } from "./cash-aware-actions";
import { DatePicker } from "@/components/ui/date-picker";
import { Picker } from "@/components/ui/picker";
import { BOND_FAMILIES, bondName, validBondIdentifier } from "../domain/international-bond";
import { bondReference } from "../domain/bond-reference";
import { applyBondLookup, type BondLookupResult } from "../domain/bond-lookup";
import { governmentBondFields, isUsTreasuryIdentifier, bondIssuerCountryDefault } from "../domain/fixed-income-navigation";
import { validateBondEntry, bondEntryLabels } from "../domain/bond-entry";
import { FieldFeedbackProvider } from "./field-feedback";
import { Field, inputClass } from "./edit-dialogs";

import type { PositionFormMonth, ImportPositionInitial } from "./position-form-dialog";
import type { NewAccountInput } from "../application/month-editing";

const structures = { Fixed: "Fixed Coupon", Zero: "Zero Coupon / Treasury Bills / STRIPS", Floating: "Floating Rate / FRNs", Inflation: "Inflation Linked / TIPS", Callable: "Callable / Putable / Convertible", Amortizing: "Amortizing / Securitized", Other: "Other / Structured" };
export function InternationalBondForm({ defaultIssuerCountry, governmentCountry, month, account, onSaved, prepareOnly, importInitial, formId, onPendingChange, onValidationChange }: { defaultIssuerCountry?: string; governmentCountry?: string; month: PositionFormMonth; account: { accountId?: string; newAccount?: NewAccountInput } | null; onSaved: (result: EditActionResult) => void; prepareOnly?: (input: unknown) => Promise<EditActionResult>; importInitial?: ImportPositionInitial; formId: string; onPendingChange: (pending: boolean) => void; onValidationChange: (issues: string[]) => void }) {
 const { formatChartDay, formatCurrency } = useFormatters();

 const tr = useT();

  const isTreasury=governmentCountry==='United States';
  const entryLabels=isTreasury?{...bondEntryLabels,totalPaid:'Total Paid, Including Interest and Fees'}:bondEntryLabels;
  const initialFields = () => ({...governmentBondFields(governmentCountry), ...(importInitial?{identifier:importInitial.symbol.replace(/^BOND:/i,""),quantity:importInitial.quantity,settlementDate:importInitial.date.slice(0,10),totalPaid:importInitial.amount,currency:importInitial.currency}:{}), ...(!governmentCountry && bondIssuerCountryDefault(defaultIssuerCountry)?{issuerCountry:bondIssuerCountryDefault(defaultIssuerCountry)}:{})});
  const [model, setModel] = useState(() => ({ fields: initialFields(), touched: new Set<string>() }));
  const fields = model.fields;
  const [latestPurchaseDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [treasuryPrices,setTreasuryPrices]=useState<UsTreasuryPrice[]>([]);
  const [marketTermResult,setMarketTermResult]=useState<{identifier:string;terms:(Omit<TreasuryMarket,'observations'> & {maturityDate:string}) | null} | null>(null);
  const [priceStatus,setPriceStatus]=useState<'loading'|'ready'|'error'>('loading');
  useEffect(()=>{
    if(governmentCountry!=='United States')return;
    const controller=new AbortController();
    fetch('/api/quotes/us-treasury-prices',{signal:controller.signal}).then(async response=>{
      if(!response.ok)throw new Error('Unavailable');
      const data=await response.json() as {prices:UsTreasuryPrice[]};
      if(!controller.signal.aborted){setTreasuryPrices(data.prices);setPriceStatus('ready');}
    }).catch(()=>{if(!controller.signal.aborted)setPriceStatus('error');});
    return()=>controller.abort();
  },[governmentCountry]);
  const [automatic, setAutomatic] = useState<string[]>([]);
  const [lookupResult, setLookupResult] = useState<BondLookupResult | null>(null);
  const [lookupState, setLookupState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { onPendingChange(pending); }, [pending, onPendingChange]);
  const updateField = (key: keyof typeof fields, value: string) => {
    setAutomatic((p) => p.filter((k) => k !== key));
    setModel((previous) => ({ fields: { ...previous.fields, [key]: value }, touched: new Set(previous.touched).add(key) }));
  };
  const identifier = fields.identifier.trim().toUpperCase();
  const selectedPrice=treasuryPrices.find(row=>row.cusip===(identifier.startsWith('US')&&identifier.length===12?identifier.slice(2,11):identifier));
  useEffect(()=>{
    if(governmentCountry!=='United States'||!isUsTreasuryIdentifier(identifier))return;
    const controller=new AbortController();
    fetch(`/api/quotes/us-treasury-terms?identifier=${encodeURIComponent(identifier)}`,{signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error('Unavailable');return response.json();})
      .then(data=>{if(!controller.signal.aborted)setMarketTermResult({identifier,terms:data.terms});}).catch(()=>{if(!controller.signal.aborted)setMarketTermResult({identifier,terms:null});});
    return()=>controller.abort();
  },[identifier,governmentCountry]);
  const marketTerms=marketTermResult?.identifier===identifier?marketTermResult.terms:null;
  const marketAvailable=Boolean(governmentCountry==='United States' && selectedPrice && marketTerms && marketTerms.securityType===selectedPrice.type && marketTerms.maturityDate===selectedPrice.maturityDate && (marketTerms.securityType==='FRN'||Number(marketTerms.couponRate)===Number(selectedPrice.couponRate)));
  const useMarket=marketAvailable;
  const marketError = 'Could not retrieve market value. Please try again later.';
  const marketLoading = priceStatus==='loading'||Boolean(selectedPrice&&marketTermResult?.identifier!==identifier);
  const locked = (key: string) => isTreasury && (["identifier", "family", "issuer", "issuerCountry", "currency", "structure", "maturityDate"].includes(key) || automatic.includes(key));
  const referenceSource = lookupResult?.sources.find((source) => source.name === "Issuer reference") ?? lookupResult?.sources.find((source) => source.name !== "OpenFIGI");
  const displayName = fields.issuer || (lookupResult?.instrumentName?.replace(/\b[A-Z][A-Z]+\b/g, (word) => ["US", "USA", "UK", "NA", "PLC", "AG", "NV", "SA"].includes(word) ? word : word[0] + word.slice(1).toLowerCase()));
  useEffect(() => {
    if (!validBondIdentifier(identifier)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookupState("loading");
      try {
        const response = await fetch("/api/bonds/reference", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier }), signal: controller.signal });
        if (!response.ok) throw new Error("Lookup unavailable");
        const result: BondLookupResult = await response.json();
        if (controller.signal.aborted || result.identifier !== identifier) return;
        setModel((current) => {
          const next = applyBondLookup(current.fields, result, current.touched);
          return { ...current, fields: { ...next, dayCount: bondReference(identifier)?.fixedCoupon?.dayCount ?? "Manual" } };
        });
        setAutomatic(Object.keys(result.fields));
        setLookupResult(result); setLookupState("done");
      } catch { if (!controller.signal.aborted) setLookupState("error"); }
    }, 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [identifier, attempt]);
  const validation = validateBondEntry(fields, latestPurchaseDay,Boolean(prepareOnly));
  if(isTreasury && !marketAvailable)validation.errors.identifier=marketLoading?'Checking market value…':marketError;
  if(governmentCountry){
    if(fields.family!=='Sovereign')validation.errors.family='Choose Government Bonds.';
    if(governmentCountry!=='Other'&&fields.issuerCountry!==governmentCountry)validation.errors.issuerCountry='Use the selected issuing country.';
    if(governmentCountry==='United States'&&fields.currency!=='USD')validation.errors.currency='U.S. Treasuries use USD.';
    if(governmentCountry==='United States'&&identifier&&!isUsTreasuryIdentifier(identifier))validation.errors.identifier='Enter a U.S. Treasury CUSIP or ISIN.';
  }
  const issueNames = Object.keys(validation.errors).map((key) => entryLabels[key] ?? "Bond details");
  const issueKey = JSON.stringify(issueNames);
  useEffect(() => { onValidationChange(JSON.parse(issueKey)); }, [issueKey, onValidationChange]);
  const calculated = validation.calculated;
  const feedback = Object.fromEntries(validation.required.map((key) => [entryLabels[key], { valid: !validation.errors[key], message: validation.errors[key], automatic: (automatic.includes(key) || (isTreasury && ["family","issuer","issuerCountry","currency","identifier"].includes(key))) && !model.touched.has(key) }]));
  function submit() {
    if (pending) return;
    setError(null);
    try {
      if (isTreasury && !marketAvailable) throw new Error(marketLoading ? "Checking market value…" : marketError);
      if (Object.keys(validation.errors).length) throw new Error("Complete the required bond details.");
      if (!validation.parsed.success) throw new Error("Review the bond details.");
      if (!account) throw new Error("Choose a portfolio account.");
      const bond = validation.parsed.data;
      start(async () => {
        const result = await (prepareOnly ?? addPositionAction)({ monthId: month.id, addition: { ...account, newAsset: { kind: "international-bond", name: bondName(bond), ticker: null, maturityDate: bond.maturityDate, quoteCheckToken: null, manualPriceBrl: null, bondContract: bond, treasuryMarketRequested: useMarket }, value: bond.faceAmount, allocations: [], strategy: null } });
        if (result.ok) onSaved(result); else setError(result.message);
      });
    } catch (e) { setError(e instanceof Error ? e.message : "Review the bond details."); }
  }
  const fieldError = (key: keyof typeof fields) => !(isTreasury && key === "identifier") && fields[key].trim() && validation.errors[key] ? <p role="alert" className="mt-1 text-xs text-destructive">{tr.error(validation.errors[key])}</p> : null;
  const text = (key: keyof typeof fields, label: string, placeholder: string, numeric = false) => <div className={["purchaseAccruedPerBond", "totalPaid"].includes(key) ? "sm:col-span-2" : undefined}><Field label={tr(label)}><input aria-label={tr(label)} readOnly={locked(key)} className={inputClass} value={fields[key]} inputMode={numeric ? "decimal" : "text"} placeholder={placeholder} onChange={(e) => { if (key === "identifier") {  setAutomatic([]); setLookupResult(null); setLookupState("idle"); setModel({ fields: { ...initialFields(), identifier: e.target.value }, touched: new Set() }); } else updateField(key, e.target.value); }} maxLength={key === "identifier" ? 12 : 80} /></Field>{fieldError(key)}</div>;
  return <FieldFeedbackProvider fields={feedback}><form noValidate id={formId} className="space-y-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
    <h2 className="text-base font-semibold">{governmentCountry==='United States' ? tr("U.S. Treasury Details") : governmentCountry ? tr("Government Bond Details") : tr("Bond Details")}</h2>
    {!isTreasury ? <p className="text-xs text-muted-foreground" role="note">{tr("Purchase-Cost Tracking · No Automatic Market Pricing")}</p> : null}
    {governmentCountry==='United States' ? <div className="space-y-3">
      <Field label={tr("U.S. Treasury Security")}><Picker aria-label={tr("U.S. Treasury Security")} value={selectedPrice?.cusip??null} options={treasuryPrices.map(row=>({value:row.cusip,label:`${row.type==='Bill'?'T-Bill':row.type==='Note'?'T-Note':row.type==='Bond'?'T-Bond':row.type}${row.type==='Bill'?'':` ${row.couponRate}%`} · ${formatChartDay(row.maturityDate)}`,hint:row.cusip}))} placeholder={priceStatus==='loading'?'Loading Official Securities…':'Search CUSIP or Maturity'} onValueChange={cusip=>{setAutomatic([]);setLookupResult(null);setLookupState('idle');const row=treasuryPrices.find(price=>price.cusip===cusip);if(!row)return;setAutomatic(['identifier','family','issuer','issuerCountry','currency','structure','maturityDate']);setModel({fields:{...initialFields(),identifier:cusip,maturityDate:row.maturityDate,structure:row.type==='Bill'?'Zero':row.type==='TIPS'?'Inflation':row.type==='FRN'?'Floating':'Fixed'},touched:new Set()});}} /></Field>
      {selectedPrice?<div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3 text-sm">
        <p className="text-xs text-muted-foreground">{tr("Daily Reference per USD 100 Face Value")}</p>
        <p className="font-mono font-medium text-primary">USD {Number(selectedPrice.referenceBidPer100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</p>
        <p className="text-xs text-muted-foreground">{formatChartDay(selectedPrice.quoteDate)} · <a href="https://www.treasurydirect.gov/GA-FI/FedInvest/todaySecurityPriceDetail" target="_blank" rel="noreferrer" className="underline">{tr("U.S. Treasury")}</a></p>
      </div>:<p className="text-xs text-muted-foreground">{priceStatus==='loading'?tr("Checking Official Price…"):priceStatus==='error'||identifier||treasuryPrices.length===0?'':tr("Choose a Security From the List")}</p>}
      {!marketLoading&&!marketAvailable&&(priceStatus==='error'||Boolean(identifier)||treasuryPrices.length===0)?<p role="alert" className="text-sm text-destructive">{marketError}</p>:null}
    </div> : null}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">{text("identifier", "ISIN / CUSIP", governmentCountry==='United States'?'U.S. Treasury CUSIP or ISIN':'US172967KU42')}
      <div className="text-[10px] leading-snug text-muted-foreground" role="status" aria-live="polite">
        {lookupState === "loading" ? tr("Looking up bond details…") : lookupState === "error" ? <>{isTreasury ? tr("Official Details Unavailable. Try Again.") : tr("Lookup unavailable · enter the details manually.")} <button type="button" className="text-primary underline" onClick={() => setAttempt((p) => p + 1)}>{tr("Try again")}</button></> : lookupState === "done" ? <>
          {lookupResult?.sources.length ? <>{displayName || tr("Details found")}{referenceSource ? <> · <a className="text-primary underline underline-offset-2" href={referenceSource.url} target="_blank" rel="noreferrer">{tr("Issuer reference")}</a></> : null}</> : isTreasury ? tr("Official Details Not Verified.") : tr("No confirmed details found · enter manually.")}
          {lookupResult?.conflicts.length ? (isTreasury ? " " + tr("· Conflicting Official Details.") : " " + tr("· Conflicting details left manual.")) : ""}
          {lookupResult?.unavailable.length ? " " + tr("· Some sources unavailable.") : ""}
        </> : null}
      </div></div>
      <Field label={tr("Bond Type")}>{isTreasury ? <input className={inputClass} value="Government Bonds" readOnly /> : <Picker aria-label={tr("Bond type")} searchable={false} options={Object.entries(BOND_FAMILIES).filter(([value])=>!governmentCountry||value==='Sovereign').map(([value, label]) => ({ value, label }))} value={fields.family || null} onValueChange={(v) => updateField("family", v)} />}</Field>
      {text("issuer", "Issuer", "Citigroup Inc.")}{text("issuerCountry", "Issuer Country", "United States")}
      <Field label={tr("Bond Currency")}>{isTreasury ? <input className={inputClass} value="USD · US Dollar" readOnly /> : <Picker aria-label={tr("Bond currency")} searchable={false} value={fields.currency || null} onValueChange={(v) => updateField("currency", v)} options={[{ value: "USD", label: "USD · US Dollar" }, { value: "EUR", label: "EUR · Euro" }]} />}</Field>
      <Field label={tr("Structure")}>{isTreasury ? <input className={inputClass} value={fields.structure ? (fields.structure==="Zero"?"Treasury Bill":structures[fields.structure as keyof typeof structures]) : ""} readOnly /> : <Picker aria-label={tr("Bond structure")} searchable={false} value={fields.structure || null} onValueChange={(v) => { updateField("structure", v); }} options={Object.entries(structures).map(([value, label]) => ({ value, label }))} />}</Field>
      <Field label={tr("Maturity Date")}>{isTreasury ? <input className={inputClass} value={fields.maturityDate?formatChartDay(fields.maturityDate):""} readOnly /> : <DatePicker aria-label={tr("Bond maturity date")} min={prepareOnly?"2000-01-01":new Date(Date.parse(latestPurchaseDay) + 86_400_000).toISOString().slice(0, 10)} value={fields.maturityDate} onChange={(v) => updateField("maturityDate", v)} />}</Field>
      {text("faceValuePerBond", `Face Value per Bond (${fields.currency || "USD / EUR"})`, "1000", true)}
    </div>
    {fields.structure === "Fixed" ? <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{tr("Regular Fixed Coupons")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {text("annualRate", "Annual Coupon Rate (%)", "4.125", true)}
        <Field label={tr("Coupon Frequency")}><Picker disabled={locked("frequency")} aria-label={tr("Coupon frequency")} value={fields.frequency} onValueChange={(v) => updateField("frequency", v)} searchable={false} options={[{ value: "1", label: "Annual" }, { value: "2", label: "Semi-annual" }, { value: "4", label: "Quarterly" }, { value: "12", label: "Monthly" }]} /></Field>
        <div><Field label={tr("Next Scheduled Coupon Date")}><DatePicker disabled={locked("anchorDate")} aria-label={tr("Next scheduled coupon date")} value={fields.anchorDate} onChange={(v) => updateField("anchorDate", v)} /></Field>{fieldError("anchorDate")}</div>
        {text("purchaseAccruedPerBond", `Interest Paid at Purchase / Bond (${fields.currency || "USD / EUR"})`, "10.43", true)}
      </div>
    </div> : null}
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{tr("Your Purchase")}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">{text("quantity", "Number of Bonds", "10", true)}
        </div>
        <div><Field label={tr("Purchase Date")}><DatePicker aria-label={tr("Purchase date")} max={latestPurchaseDay} value={fields.settlementDate} onChange={(v) => updateField("settlementDate", v)} /></Field>{fieldError("settlementDate")}</div>
        {text("totalPaid", `Total Paid, Including ${governmentCountry==='United States'?'Interest and ':''}Fees (${fields.currency || "USD / EUR"})`, "992.31", true)}
        {fields.structure !== "Fixed" ? text("purchaseAccruedPerBond", `Interest Paid at Purchase / Bond (${fields.currency || "USD / EUR"})`, fields.structure === "Zero" ? "0" : "10.43", true) : null}
      </div>
    </div>
    {calculated && fields.currency ? <dl className="grid grid-cols-1 gap-3 rounded-xl bg-muted/30 p-3 text-sm sm:grid-cols-2">
      {[["Nominal Amount Held", calculated.faceAmount], ["Total Interest Paid at Purchase", calculated.accruedInterestPaid]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{tr(label)}</dt><dd className="mt-1 font-medium">{formatCurrency(Number(value), fields.currency as "USD" | "EUR")}</dd></div>)}
    </dl> : null}
    {useMarket&&selectedPrice&&marketTerms&&calculated ? (()=>{
      try {
        const face=Number(calculated.faceAmount);
        const accrued=treasuryAccrued({...marketTerms,observations:[]},marketTerms.maturityDate,latestPurchaseDay,calculated.faceAmount).toNumber();
        const ratio=marketTerms.securityType==='TIPS'?Number(marketTerms.indexes?.find(p=>p.date===latestPurchaseDay)?.indexRatio):1;
        const total=face*Number(selectedPrice.referenceBidPer100)/100*ratio+accrued;
        if(!Number.isFinite(total)||!normalizeLocaleNumberInput(fields.quantity))return null;
        return <div className="space-y-1 rounded-xl border border-border p-3 text-sm"><p className="text-xs text-muted-foreground">{tr("Estimated Position Value")}</p><p className="font-mono text-primary">{formatCurrency(total,'USD')}</p><p className="text-xs text-muted-foreground">{tr("Includes") + " "}{formatCurrency(accrued,'USD')} {" " + tr("accrued interest.")}</p></div>;
      } catch {return null;}
    })() : null}
    {error ? <p role="alert" className="text-sm text-destructive">{tr.error(error)}</p> : null}
  </form></FieldFeedbackProvider>;
}
