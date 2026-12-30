"use client";
import {RiskHelp} from "@/modules/portfolio/ui/risk-help";
import { useT } from "@/lib/i18n/provider";


import { APP_LOCALES, type AppLocale } from "@/lib/i18n/locale";
import { CircleNotchIcon } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Picker } from "@/components/ui/picker";
import { CASH_CURRENCIES, type CashCurrency } from "@/modules/portfolio/domain/cash-ledger";
import { normalizeLocaleNumberInput } from "@/modules/portfolio/presentation/portfolio-format";
import { registrationPreferences } from "../registration-preferences";
import { authClient } from "@/modules/auth/auth-client";
import { passwordPolicyError, PASSWORD_REQUIREMENTS, MAX_PASSWORD_LENGTH } from "../password-policy";
import { Field, inputClass, primaryButtonClass } from "@/modules/portfolio/ui/edit-dialogs";

export function SignInForm({ redirectTo }: { redirectTo: string }) {
 const tr = useT();

  const router = useRouter();
  const [step,setStep]=useState(0),[benchmark,setBenchmark]=useState("SP500");
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const [financial,setFinancial]=useState(false),[age,setAge]=useState(''),[earnings,setEarnings]=useState(''),[incomeCurrency,setIncomeCurrency]=useState<CashCurrency>('USD');
  const [locale,setLocale]=useState<AppLocale>("en");
  const [mainCurrency, setMainCurrency] = useState<CashCurrency>("USD"), [currencies, setCurrencies] = useState<CashCurrency[]>(["USD"]), [riskFreeRate, setRiskFreeRate] = useState("2");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    if(registering){for(const field of element.querySelectorAll<HTMLInputElement>('[data-registration-step="2"] input')){if(!field.reportValidity())return;}}
    const form = new FormData(element);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!email || !password) { setError("Enter your email and password."); return; }
    const name = String(form.get("name") ?? "").trim();
    if (registering && (!name || name.length > 100)) { setError("Enter your name (up to 100 characters)."); return; }
    const issue = registering ? passwordPolicyError(password) : null;
    if (issue) { setError(issue); return; }
    const preferences = registrationPreferences.safeParse({ benchmark:benchmark==="CDI"&&!currencies.includes("BRL")?"SP500":benchmark, ...(financial?{financialAge:Number(age),financialEarnings:earnings,financialCurrency:currencies.includes(incomeCurrency)?incomeCurrency:currencies[0]}:{}),locale, reportingCurrency: mainCurrency, enabledCurrencies: currencies, riskFreeRate: Number(normalizeLocaleNumberInput(riskFreeRate) ?? NaN) });
    if (registering && (!riskFreeRate.trim() || !preferences.success)) { setError("Choose your currencies and a Risk-Free Rate from 0 to 100, with up to two decimals."); return; }
    setPending(true);
    setError(null);
    try {
      const result = registering
        ? await authClient.signUp.email({ email, password, name, portfolioName:String(form.get("portfolioName")??"").trim(), ...(preferences.success ? preferences.data : {}) })
        : await authClient.signIn.email({ email, password, rememberMe: true });
      if (result.error) {
        setError(result.error.status === 429
          ? "Too many attempts. Wait a moment and try again."
          : registering && result.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
          ? "An account with this email already exists. Sign in instead."
          : registering ? "Could not create this account. Check your details or sign in if you already have an account."
          : "Incorrect email or password.");
        return;
      }
      if (registering) {
        element.reset();
        setRegistering(false);
        setCreated(true);
      } else {
        const continuation = result.data as { redirect?: boolean; url?: string } | null;
        if (continuation?.redirect && continuation.url) { window.location.assign(continuation.url); return; }
        router.replace(redirectTo);
        router.refresh();
      }
    } catch {
      setError("Could not complete the request right now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const next=(form:HTMLFormElement)=>{
    const section=form.querySelector(`[data-registration-step="${step}"]`);
    const fields=section?.querySelectorAll<HTMLInputElement>('input')??[];
    for(const field of fields){if(!field.reportValidity())return;}
    if(step===0){const password=form.querySelector<HTMLInputElement>('[name="password"]')?.value??"";const issue=passwordPolicyError(password);if(issue){setError(issue);return;}}
    setError(null);setStep(value=>Math.min(2,value+1));
  };
  return <form noValidate={registering} onSubmit={event=>{if(registering&&step<2){event.preventDefault();next(event.currentTarget);}else void submit(event);}} className="space-y-4" aria-label={registering ? tr("Create an Account") : tr("Sign In")}>
    {created ? <p role="status" className="text-sm text-primary">{tr("Account created. Sign in to start your empty portfolio.")}</p> : null}
    {registering?<ol aria-label={tr("Registration steps")} className="flex gap-2 text-xs text-muted-foreground">{["Account","Preferences","Portfolio"].map((label,index)=><li key={label} aria-current={step===index?"step":undefined} className={step===index?"text-primary":""}>{index+1}. {tr(label)}</li>)}</ol>:null}
    <div data-registration-step="0" hidden={registering&&step!==0} className="space-y-4">
    {registering ? <Field label={tr("Name")}><input aria-label={tr("Name")} name="name" autoComplete="name" maxLength={100} required disabled={pending} className={inputClass} /></Field> : null}
    <Field label={tr("Email")}><input aria-label={tr("Email")} name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} required disabled={pending} className={inputClass} /></Field>
    <Field label={tr("Password")}><input aria-label={tr("Password")} name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} maxLength={MAX_PASSWORD_LENGTH} required disabled={pending} aria-describedby={registering ? "password-requirements" : undefined} className={inputClass} /></Field>
    {registering ? <p id="password-requirements" className="text-xs text-muted-foreground">{tr(PASSWORD_REQUIREMENTS)}</p> : null}
    </div>
    {registering ? <><div data-registration-step="1" hidden={step!==1} className="space-y-4"><Field label={tr("Main Language")}><Picker aria-label={tr("Main Language")} value={locale} onValueChange={value=>setLocale(value as AppLocale)} options={APP_LOCALES.map(value=>({value,label:value === "en" ? "English" : "Português (Brasil)"}))}/></Field><Field label={tr("Main Currency")}><Picker aria-label={tr("Main portfolio currency")} value={mainCurrency} onValueChange={value => { const code = value as CashCurrency; setMainCurrency(code); setCurrencies(current => current.includes(code) ? current : [...current, code]); }} options={CASH_CURRENCIES.map(value => ({ value, label: value }))}/></Field><fieldset><legend className="text-xs font-medium">{tr("Enabled Currencies")}</legend><div className="mt-2 flex flex-wrap gap-4">{CASH_CURRENCIES.map(code => <label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={currencies.includes(code)} disabled={pending || code === mainCurrency} onChange={event => setCurrencies(current => event.target.checked ? [...current, code] : current.filter(value => value !== code))} className="size-4 accent-primary"/>{code}</label>)}</div></fieldset><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={financial} onChange={e=>setFinancial(e.target.checked)}/>{tr('Add annual financial profile')}</label>{financial?<div className="grid gap-3 sm:grid-cols-2"><Field label={tr('Age at year end')}><input required type="number" min="16" max="100" aria-label={tr('Age at year end')} value={age} onChange={e=>setAge(e.target.value)} className={inputClass}/></Field><Field label={tr('Income currency')}><Picker aria-label={tr('Income currency')} value={currencies.includes(incomeCurrency)?incomeCurrency:currencies[0]} onValueChange={v=>setIncomeCurrency(v as CashCurrency)} options={currencies.map(value=>({value,label:value}))}/></Field><Field label={tr('Eligible annual gross income')}><input required type="number" min="0" step="0.01" aria-label={tr('Eligible annual gross income')} value={earnings} onChange={e=>setEarnings(e.target.value)} className={inputClass}/></Field></div>:null}</div><div data-registration-step="2" hidden={step!==2} className="space-y-4">{registering?<Field label={tr("Portfolio Name")}><input name="portfolioName" aria-label={tr("Portfolio Name")} maxLength={80} required disabled={pending} className={inputClass}/></Field>:null}<Field label={tr("Benchmark")} help={<RiskHelp compact name="Benchmark">A reference used to compare your portfolio’s performance.</RiskHelp>}><Picker aria-label={tr("Benchmark")} value={benchmark==="CDI"&&!currencies.includes("BRL")?"SP500":benchmark} onValueChange={setBenchmark} options={[{value:"SP500",label:"S&P 500"},...(currencies.includes("BRL")?[{value:"CDI",label:"CDI"}]:[]),{value:"USD",label:tr("US Dollar")}]}/></Field><Field label={tr("Risk-Free Rate (%/yr)")} help={<RiskHelp compact name="Risk-Free Rate">Annual return used as the low-risk reference for risk comparisons.</RiskHelp>}><input aria-label={tr("Risk-Free Rate")} inputMode="decimal" value={riskFreeRate} disabled={pending} onChange={event => setRiskFreeRate(event.target.value)} className={inputClass} required/></Field><p className="text-xs leading-5 text-muted-foreground">{tr("You can change your account preferences in Settings and portfolio preferences in Edit Portfolio.")}</p></div></> : null}
    {error ? <p role="alert" className="text-xs leading-relaxed text-destructive">{tr.error(error)}</p> : null}
    {registering&&step>0?<button type="button" disabled={pending} className="text-xs text-muted-foreground underline" onClick={()=>{setError(null);setStep(value=>value-1);}}>{tr("Back")}</button>:null}
    {registering&&step<2?<button type="button" disabled={pending} className={`${primaryButtonClass} w-full`} onClick={event=>next(event.currentTarget.form!)}>{tr("Continue")}</button>:<button type="submit" disabled={pending} className={`${primaryButtonClass} w-full`}>
      {pending ? <CircleNotchIcon aria-hidden="true" size={14} className="animate-spin" /> : null}
      {registering ? tr("Create an Account") : tr("Sign In")}
    </button>}
    <p className="text-center text-xs text-muted-foreground">
      {registering ? tr("Already have an account?") + " " : tr("New here?") + " "}
      <button type="button" disabled={pending} className="rounded text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => {
        setRegistering(!registering);setStep(0);
        setCreated(false);
        setError(null);
      }}>{registering ? tr("Sign In") : tr("Create an Account")}</button>
    </p>
  </form>;
}
