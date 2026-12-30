'use client';
import Link from 'next/link';
import {Tooltip} from '@base-ui/react/tooltip';
import {InfoIcon} from '@phosphor-icons/react/dist/ssr';
import {useT,useIntlLocale} from '@/lib/i18n/provider';
import {pensionPlanSummary} from '../domain/irish-pension';
import {estimatePensionTaxRelief} from '../domain/pension-tax-estimate';
import {titleCaseLabel} from '../presentation/title-case-label';
import type {readPensions} from '../application/irish-pension';
function MetricInfo({text,label}:{text:string;label:string}){
 return <Tooltip.Root><Tooltip.Trigger type="button" aria-label={label} className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><InfoIcon size={13}/></Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner sideOffset={6} className="z-50"><Tooltip.Popup className="max-w-64 rounded-xl border border-border bg-popover px-3 py-2 text-xs leading-5 text-popover-foreground shadow-lg">{text}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>;
}
export function PensionPanel({state,assetId}:{state:Awaited<ReturnType<typeof readPensions>>;assetId:string;editable?:boolean}){
 const tr=useT(),locale=useIntlLocale(),plan=state.plans.find(p=>p.id===assetId),s=state.statistics;
 if(!plan)return null;
 const label=(key:string)=>titleCaseLabel(tr(key),locale),money=(v:string|number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(Number(v)),summary=pensionPlanSummary(plan.plan),year=state.profile?.year??new Date().getUTCFullYear();
 const estimate=s&&state.profile?estimatePensionTaxRelief(state.profile.earnings,s.eligible,2027):null;
 type Card={name:string;value:string|number|null;help:string};
 const cards=(items:Card[],columns='lg:grid-cols-4')=><dl className={`grid grid-cols-2 gap-2 ${columns}`}>{items.map(({name,value,help})=><div key={name} className="min-w-0 rounded-xl border border-border px-3 py-2.5"><dt className="flex items-center justify-between gap-1 text-[11px] text-muted-foreground"><span>{label(name)}</span><MetricInfo label={label(name)} text={help}/></dt><dd className="mt-0.5 font-mono text-sm">{value===null?'—':money(value)}</dd></div>)}</dl>;
 const reference=estimate?`${tr('Reference Band · Single Person')} · ${estimate.year}: 20% ${tr('up to')} ${money(estimate.standardBand)}; 40% ${tr('above')}. ${tr('Estimate before tax credits; excludes employer contributions, USC and PRSI.')}`:tr('No verified tax band is available for this year.');
 const slices=s?[{label:'Contributed',value:s.eligible,color:'bg-primary'},{label:'Remaining',value:s.remaining,color:'bg-muted'}]:[];
 return <Tooltip.Provider delay={100}><section className="premium-panel my-4 rounded-2xl p-4 sm:p-5">
 <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">{label('Annual pension allowance')} · {year}</h2><span className="text-[11px] text-muted-foreground">{label('All your Irish pension plans')}</span></div>
 {s?<>
 <div className="mt-3 rounded-xl border border-border p-3"><div className="mb-2 flex justify-between gap-3 text-xs"><span>{label('Annual limit used')}</span><span className="font-mono">{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(s.usedPercent)}%</span></div><div role="group" aria-label={tr('Annual limit used')} className="flex h-5 overflow-hidden rounded-full bg-muted">{slices.map(part=><Tooltip.Root key={part.label}><Tooltip.Trigger aria-label={`${label(part.label)}: ${money(part.value)}`} className={`${part.color} cursor-default hover:brightness-125 focus-visible:outline-2 focus-visible:outline-ring ${Number(part.value)>0?'min-w-1':''}`} style={{flex:Number(part.value)||0}}/><Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup className="rounded-xl border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">{label(part.label)} · <span className="font-mono">{money(part.value)}</span></Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>)}</div><dl className="mt-2 grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-3">{[['Contributed',s.personal],['Tax Limit',s.cap],['Remaining',s.remaining]].map(([name,value])=><div key={name} className="flex flex-wrap justify-between gap-x-2 sm:block"><dt className="text-muted-foreground">{label(name)}<MetricInfo label={label(name)} text={tr(name==='Contributed'?'Your regular contributions and AVCs in this tax year.':name==='Tax Limit'?'Maximum personal contributions eligible for relief, based on age and eligible annual income.':'Personal contributions still available within this year’s tax-relief limit.')}/></dt><dd className="font-mono">{money(value)}</dd></div>)}</dl>{Number(s.excess)>0?<p className="mt-2 text-xs text-destructive">{label('Above the annual limit')} · {money(s.excess)}</p>:null}</div>
 <div className="mt-3">{cards([
 {name:'Employer',value:s.employer,help:tr('Company contributions this year; excluded from your personal tax-relief limit.')},
 {name:'Regular Contributions',value:s.employee,help:tr('Your normal payroll contributions this tax year.')},
 {name:'AVC',value:s.avc,help:tr('Your extra voluntary contributions, in addition to normal payroll contributions.')},
 {name:'Estimated Tax Saving',value:estimate?.amount??null,help:`${tr('Based on eligible personal contributions already recorded this tax year, not a projection to the annual limit.')} ${reference}`},
 ])}</div></>:<Link href="/configuracao#financial-profile" className="text-xs text-primary underline">{tr('Complete your annual financial profile in EUR in Account Settings.')}</Link>}
 <div className="mt-4"><h3 className="mb-2 text-xs font-medium">{label('Recorded plan totals')}</h3>{cards([
 {name:'Contributions',value:summary.contributions,help:tr('Personal and company money added since the opening balance; excludes investment gains.')},
 {name:'Withdrawals',value:summary.withdrawals,help:tr('Recorded money taken out of this plan.')},
 {name:'Plan Costs',value:summary.fees,help:tr('Recorded fund or provider charges, not Income Tax. Costs already included in a balance are not deducted again.')},
 {name:'Investment Result',value:summary.netResult,help:tr('Recorded balance minus net contributions, in EUR; includes only gains or losses evidenced by recorded balances.')},
 ])}</div>
 </section></Tooltip.Provider>;
}
