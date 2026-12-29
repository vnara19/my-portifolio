'use client';
import Link from 'next/link';
import {Tooltip} from '@base-ui/react/tooltip';
import {useT,useIntlLocale} from '@/lib/i18n/provider';
import {pensionPlanSummary} from '../domain/irish-pension';
import {estimatePensionTaxRelief} from '../domain/pension-tax-estimate';
import {titleCaseLabel} from '../presentation/title-case-label';
import type {readPensions} from '../application/irish-pension';
import {PensionPlanSettings} from './pension-plan-settings';
export function PensionPanel({state,assetId,editable=true}:{state:Awaited<ReturnType<typeof readPensions>>;assetId:string;editable?:boolean}){
 const tr=useT(),locale=useIntlLocale(),plan=state.plans.find(p=>p.id===assetId),s=state.statistics;
 if(!plan)return null;
 const label=(key:string)=>titleCaseLabel(tr(key),locale),money=(v:string|number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(Number(v)),summary=pensionPlanSummary(plan.plan),year=state.profile?.year??new Date().getUTCFullYear();
 const estimate=s&&state.profile?estimatePensionTaxRelief(state.profile.earnings,s.eligible,state.profile.year):null;
 const cards=(items:(string|number)[][])=><dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map(([name,value])=><div key={name} className="rounded-xl border border-border p-3"><dt className="text-[11px] text-muted-foreground">{label(String(name))}</dt><dd className="mt-1 font-mono text-sm">{money(value)}</dd></div>)}</dl>;
 const slices=s?[{label:'Contributed',value:s.eligible,color:'bg-primary'},{label:'Remaining',value:s.remaining,color:'bg-muted'}]:[];
 return <section className="premium-panel my-5 rounded-2xl p-4 sm:p-5"><h2 className="mb-4 text-base font-semibold">{label('Pension plan')}</h2>{editable?<PensionPlanSettings state={state} assetId={assetId}/>:<p className="text-xs text-muted-foreground">{plan.plan.provider}</p>}
 <div className="mb-3 mt-5 flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-sm font-medium">{label('Annual pension allowance')} · {year}</h3><span className="text-[11px] text-muted-foreground">{label('All your Irish pension plans')}</span></div>
 {s?<>{cards([['Your contributions this year',s.personal],['Employer contributions',s.employer],['Tax-relief contribution limit',s.cap],['Remaining to contribute',s.remaining]])}
 <div className="mt-4 rounded-xl border border-border p-4"><div className="mb-3 flex justify-between gap-3 text-xs"><span>{label('Annual limit used')}</span><span className="font-mono">{new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(s.usedPercent)}%</span></div><Tooltip.Provider delay={100}><div role="group" aria-label={tr('Annual limit used')} className="flex h-5 overflow-hidden rounded-full bg-muted">{slices.map(part=><Tooltip.Root key={part.label}><Tooltip.Trigger aria-label={`${label(part.label)}: ${money(part.value)}`} className={`${part.color} cursor-default hover:brightness-125 focus-visible:outline-2 focus-visible:outline-ring ${Number(part.value)>0?'min-w-1':''}`} style={{flex:Number(part.value)||0}}/><Tooltip.Portal><Tooltip.Positioner sideOffset={8} className="z-50"><Tooltip.Popup className="rounded-xl border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg"><p>{label(part.label)} · <span className="font-mono">{money(part.value)}</span></p><p className="mt-1 text-muted-foreground">{label('Tax Limit')} · {money(s.cap)}</p></Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>)}</div></Tooltip.Provider>{Number(s.excess)>0?<p className="mt-2 text-xs text-destructive">{label('Above the annual limit')} · {money(s.excess)}</p>:null}</div>
 <div className="mt-5"><h3 className="mb-3 text-sm font-medium">{label('Contribution breakdown')}</h3>{cards([['Your regular contributions',s.employee],['Extra contributions · AVC',s.avc]])}</div>
 <div className="mt-5"><h3 className="mb-3 text-sm font-medium">{label('Estimated tax relief')}</h3><div className="rounded-xl border border-border p-3 sm:max-w-sm" title={tr('Estimate before tax credits, using the reference band shown.')}><p className="text-[11px] text-muted-foreground">{label('Estimated Tax Saving')}</p><p className="mt-1 font-mono text-lg">{estimate?money(estimate.amount):'—'}</p>{estimate?<p className="mt-2 text-[11px] text-muted-foreground">{label('Reference Band · Single Person')}: 20% {tr('up to')} {money(estimate.standardBand)} · 40% {tr('above')}</p>:null}</div></div></>:<Link href="/configuracao#financial-profile" className="text-xs text-primary underline">{tr('Complete your annual financial profile in EUR in Account Settings.')}</Link>}
 <div className="mt-5"><h3 className="mb-3 text-sm font-medium">{label('Recorded plan totals')}</h3>{cards([['Contributions since opening',summary.contributions],['Withdrawals',summary.withdrawals],['Recorded fees',summary.fees],['Investment result in EUR',summary.netResult]])}</div>
 </section>;
}
