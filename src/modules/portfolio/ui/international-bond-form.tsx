"use client";

import { formatChartDay } from "../presentation/chart-date";
import type { UsTreasuryPrice } from "@/modules/quotes/domain/us-treasury-prices";
import { useEffect, useState, useTransition } from "react";
import { addPositionAction, type EditActionResult } from "@/app/actions/edit-month";
import { DatePicker } from "@/components/ui/date-picker";
import { Picker } from "@/components/ui/picker";
import { BOND_FAMILIES, bondName, validBondIdentifier } from "../domain/international-bond";
import { bondReference } from "../domain/bond-reference";
import { applyBondLookup, type BondLookupResult } from "../domain/bond-lookup";
import { governmentBondFields, isUsTreasuryIdentifier, bondIssuerCountryDefault } from "../domain/fixed-income-navigation";
import { validateBondEntry, bondEntryLabels } from "../domain/bond-entry";
import { FieldFeedbackProvider } from "./field-feedback";
import { Field, inputClass } from "./edit-dialogs";
import { formatCurrency } from "../presentation/portfolio-format";
import type { PositionFormMonth } from "./position-form-dialog";
import type { NewAccountInput } from "../application/month-editing";

const structures = { Fixed: "Fixed Coupon", Zero: "Zero Coupon / Treasury Bills / STRIPS", Floating: "Floating Rate / FRNs", Inflation: "Inflation Linked / TIPS", Callable: "Callable / Putable / Convertible", Amortizing: "Amortizing / Securitized", Other: "Other / Structured" };
export function InternationalBondForm({ defaultIssuerCountry, governmentCountry, month, account, onSaved, formId, onPendingChange, onValidationChange }: { defaultIssuerCountry?: string; governmentCountry?: string; month: PositionFormMonth; account: { accountId?: string; newAccount?: NewAccountInput } | null; onSaved: (result: EditActionResult) => void; formId: string; onPendingChange: (pending: boolean) => void; onValidationChange: (issues: string[]) => void }) {
  const initialFields = () => ({...governmentBondFields(governmentCountry), ...(!governmentCountry && bondIssuerCountryDefault(defaultIssuerCountry)?{issuerCountry:bondIssuerCountryDefault(defaultIssuerCountry)}:{})});
  const [model, setModel] = useState(() => ({ fields: initialFields(), touched: new Set<string>() }));
  const fields = model.fields;
  const [latestPurchaseDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [treasuryPrices,setTreasuryPrices]=useState<UsTreasuryPrice[]>([]);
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
  const validation = validateBondEntry(fields, latestPurchaseDay);
  if(governmentCountry){
    if(fields.family!=='Sovereign')validation.errors.family='Choose Government Bonds.';
    if(governmentCountry!=='Other'&&fields.issuerCountry!==governmentCountry)validation.errors.issuerCountry='Use the selected issuing country.';
    if(governmentCountry==='United States'&&fields.currency!=='USD')validation.errors.currency='U.S. Treasuries use USD.';
    if(governmentCountry==='United States'&&identifier&&!isUsTreasuryIdentifier(identifier))validation.errors.identifier='Enter a U.S. Treasury CUSIP or ISIN.';
  }
  if(!governmentCountry && defaultIssuerCountry==='United States' && fields.family==='Sovereign')validation.errors.family='Choose U.S. Treasuries for U.S. government bonds.';
  const issueNames = Object.keys(validation.errors).map((key) => bondEntryLabels[key] ?? "Bond details");
  const issueKey = JSON.stringify(issueNames);
  useEffect(() => { onValidationChange(JSON.parse(issueKey)); }, [issueKey, onValidationChange]);
  const calculated = validation.calculated;
  const feedback = Object.fromEntries(validation.required.map((key) => [bondEntryLabels[key], { valid: !validation.errors[key], message: validation.errors[key], automatic: automatic.includes(key) && !model.touched.has(key) }]));
  function submit() {
    if (pending) return;
    setError(null);
    try {
      if (Object.keys(validation.errors).length) throw new Error("Complete the required bond details.");
      if (!validation.parsed.success) throw new Error("Review the bond details.");
      if (!account) throw new Error("Choose a portfolio account.");
      const bond = validation.parsed.data;
      start(async () => {
        const result = await addPositionAction({ monthId: month.id, addition: { ...account, newAsset: { kind: "international-bond", name: bondName(bond), ticker: null, maturityDate: bond.maturityDate, quoteCheckToken: null, manualPriceBrl: null, bondContract: bond }, value: bond.faceAmount, allocations: [], strategy: null } });
        if (result.ok) onSaved(result); else setError(result.message);
      });
    } catch (e) { setError(e instanceof Error ? e.message : "Review the bond details."); }
  }
  const fieldError = (key: keyof typeof fields) => fields[key].trim() && validation.errors[key] ? <p role="alert" className="mt-1 text-xs text-destructive">{validation.errors[key]}</p> : null;
  const text = (key: keyof typeof fields, label: string, placeholder: string, numeric = false) => <div className={key === "purchaseAccruedPerBond" ? "[&_label>span]:text-[9px] [&_label>span]:tracking-[0.02em]" : undefined}><Field label={label}><input aria-label={label} className={inputClass} value={fields[key]} inputMode={numeric ? "decimal" : "text"} placeholder={placeholder} onChange={(e) => { if (key === "identifier") { setAutomatic([]); setLookupResult(null); setLookupState("idle"); setModel({ fields: { ...initialFields(), identifier: e.target.value }, touched: new Set() }); } else updateField(key, e.target.value); }} maxLength={key === "identifier" ? 12 : 80} /></Field>{fieldError(key)}</div>;
  return <FieldFeedbackProvider fields={feedback}><form noValidate id={formId} className="space-y-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
    <h2 className="text-base font-semibold">{governmentCountry==='United States'?'U.S. Treasury Details':governmentCountry?'Government Bond Details':'Bond Details'}</h2>
    {governmentCountry==='United States'?<div className="space-y-3">
      <Field label="U.S. Treasury Security"><Picker aria-label="U.S. Treasury Security" value={selectedPrice?.cusip??null} options={treasuryPrices.map(row=>({value:row.cusip,label:`${row.type==='Bill'?'T-Bill':row.type==='Note'?'T-Note':row.type==='Bond'?'T-Bond':row.type} ${row.couponRate}% · ${formatChartDay(row.maturityDate)}`,hint:row.cusip}))} placeholder={priceStatus==='loading'?'Loading Official Securities…':'Search CUSIP or Maturity'} onValueChange={cusip=>{setAutomatic([]);setLookupResult(null);setLookupState('idle');setModel({fields:{...initialFields(),identifier:cusip},touched:new Set()});}} /></Field>
      {selectedPrice?<div className="rounded-xl border border-border bg-muted/20 p-3 text-xs leading-5"><p className="font-medium text-primary">Reference Bid · USD {Number(selectedPrice.referenceBidPer100).toFixed(6)} per USD 100 Face</p><p className="text-muted-foreground">{formatChartDay(selectedPrice.quoteDate)} · <a href="https://www.treasurydirect.gov/GA-FI/FedInvest/todaySecurityPriceDetail" target="_blank" rel="noreferrer" className="underline">U.S. Treasury</a></p><p className="text-muted-foreground">Daily Reference · Not an Execution Price</p></div>:<p className="text-xs text-muted-foreground">{priceStatus==='loading'?'Checking the Official Daily Reference…':priceStatus==='error'?'Official Daily Reference Unavailable':identifier?'No Current Reference for This Security':'Select a Security or Enter Its CUSIP'}</p>}
      <p className="text-xs text-muted-foreground">Portfolio Valuation: Purchase Cost · Reference Prices Are Informational</p>
    </div>:null}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">{text("identifier", "ISIN / CUSIP", governmentCountry==='United States'?'U.S. Treasury CUSIP or ISIN':'US172967KU42')}
      <div className="text-[10px] leading-snug text-muted-foreground" role="status" aria-live="polite">
        {lookupState === "loading" ? "Looking up bond details…" : lookupState === "error" ? <>Lookup unavailable · enter the details manually. <button type="button" className="text-primary underline" onClick={() => setAttempt((p) => p + 1)}>Try again</button></> : lookupState === "done" ? <>
          {lookupResult?.sources.length ? <>{displayName || "Details found"}{referenceSource ? <> · <a className="text-primary underline underline-offset-2" href={referenceSource.url} target="_blank" rel="noreferrer">Issuer reference</a></> : null}</> : "No confirmed details found · enter manually."}
          {lookupResult?.conflicts.length ? " · Conflicting details left manual." : ""}
          {lookupResult?.unavailable.length ? " · Some sources unavailable." : ""}
        </> : null}
      </div></div>
      <Field label="Bond Type"><Picker aria-label="Bond type" searchable={false} options={Object.entries(BOND_FAMILIES).filter(([value])=>governmentCountry?value==='Sovereign':defaultIssuerCountry!=='United States'||value!=='Sovereign').map(([value, label]) => ({ value, label }))} value={fields.family || null} onValueChange={(v) => updateField("family", v)} /></Field>
      {text("issuer", "Issuer", "Citigroup Inc.")}{text("issuerCountry", "Issuer Country", "United States")}
      <Field label="Bond Currency"><Picker aria-label="Bond currency" searchable={false} value={fields.currency || null} onValueChange={(v) => updateField("currency", v)} options={[{ value: "USD", label: "USD · US Dollar" }, { value: "EUR", label: "EUR · Euro" }]} /></Field>
      <Field label="Structure"><Picker aria-label="Bond structure" searchable={false} value={fields.structure || null} onValueChange={(v) => { updateField("structure", v); }} options={Object.entries(structures).map(([value, label]) => ({ value, label }))} /></Field>
      <Field label="Maturity Date"><DatePicker aria-label="Bond maturity date" min={new Date(Date.parse(latestPurchaseDay) + 86_400_000).toISOString().slice(0, 10)} value={fields.maturityDate} onChange={(v) => updateField("maturityDate", v)} /></Field>
      {text("faceValuePerBond", `Face Value per Bond (${fields.currency || "USD / EUR"})`, "1000", true)}
    </div>
    {fields.structure === "Fixed" ? <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Regular Fixed Coupons</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {text("annualRate", "Annual Coupon Rate (%)", "4.125", true)}
        <Field label="Coupon Frequency"><Picker aria-label="Coupon frequency" value={fields.frequency} onValueChange={(v) => updateField("frequency", v)} searchable={false} options={[{ value: "1", label: "Annual" }, { value: "2", label: "Semi-annual" }, { value: "4", label: "Quarterly" }, { value: "12", label: "Monthly" }]} /></Field>
        <div><Field label="Next Scheduled Coupon Date"><DatePicker aria-label="Next scheduled coupon date" value={fields.anchorDate} onChange={(v) => updateField("anchorDate", v)} /></Field>{fieldError("anchorDate")}</div>
        {text("purchaseAccruedPerBond", `Interest Paid at Purchase / Bond (${fields.currency || "USD / EUR"})`, "10.43", true)}
      </div>
    </div> : null}
    <div className="space-y-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">Your Purchase</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">{text("quantity", "Number of Bonds", "10", true)}
          <p className="text-[10px] leading-snug text-muted-foreground">Nominal amount ÷ Face Value per Bond. Example: 10,000 ÷ 1,000 = 10 bonds.</p>
        </div>
        <Field label="Purchase Date"><DatePicker aria-label="Purchase date" max={latestPurchaseDay} value={fields.settlementDate} onChange={(v) => updateField("settlementDate", v)} /></Field>
        {text("totalPaid", `Total Paid, Including Fees (${fields.currency || "USD / EUR"})`, "992.31", true)}
        {fields.structure !== "Fixed" ? text("purchaseAccruedPerBond", `Interest Paid at Purchase / Bond (${fields.currency || "USD / EUR"})`, fields.structure === "Zero" ? "0" : "10.43", true) : null}
      </div>
    </div>
    {calculated && fields.currency ? <dl className="grid grid-cols-1 gap-3 rounded-xl bg-muted/30 p-3 text-sm sm:grid-cols-2">
      {[["Nominal Amount Held", calculated.faceAmount], ["Total Interest Paid at Purchase", calculated.accruedInterestPaid]].map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{formatCurrency(Number(value), fields.currency as "USD" | "EUR")}</dd></div>)}
    </dl> : null}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
  </form></FieldFeedbackProvider>;
}
