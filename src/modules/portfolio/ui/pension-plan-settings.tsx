'use client';
import {useRouter} from 'next/navigation';
import {useT} from '@/lib/i18n/provider';
import {updatePensionPlanAction} from '@/app/actions/irish-pension';
import type {readPensions} from '../application/irish-pension';
import {InlineTransactionCell} from './inline-transaction-cell';
import {pensionPlanTypes} from '../presentation/pension-plan-labels';
export function PensionPlanSettings({state,assetId}:{state:Awaited<ReturnType<typeof readPensions>>;assetId:string}){
 const tr=useT(),router=useRouter(),plan=state.plans.find(p=>p.id===assetId)!;
 const update=(patch:Record<string,unknown>)=>updatePensionPlanAction({portfolioId:state.portfolioId,requestId:crypto.randomUUID(),assetId,expectedRevision:plan.revision,name:plan.name,provider:plan.plan.provider,planType:plan.plan.planType,retirementAge:plan.plan.retirementAge??null,...patch});
 const refresh=()=>router.refresh();
 return <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs" aria-label={tr('Plan settings')}><div><dt className="text-[10px] text-muted-foreground">{tr('Plan name')}</dt><dd><InlineTransactionCell label="Plan name" type="text" maxLength={120} align="left" value={plan.name} onSave={v=>update({name:v})} onSaved={refresh}>{plan.name}</InlineTransactionCell></dd></div><div><dt className="text-[10px] text-muted-foreground">{tr('Pension provider')}</dt><dd><InlineTransactionCell label="Pension provider" type="text" maxLength={120} align="left" value={plan.plan.provider} onSave={v=>update({provider:v})} onSaved={refresh}>{plan.plan.provider}</InlineTransactionCell></dd></div><div><dt className="text-[10px] text-muted-foreground">{tr('Plan type')}</dt><dd className="py-1">{tr(pensionPlanTypes.find(([value])=>value===plan.plan.planType)![1])}</dd></div><div><dt className="text-[10px] text-muted-foreground">{tr('Planned retirement age')}</dt><dd><InlineTransactionCell label="Planned retirement age" type="text" maxLength={2} align="left" value={String(plan.plan.retirementAge??'')} onSave={v=>update({retirementAge:v.trim()?Number(v):null})} onSaved={refresh}>{plan.plan.retirementAge??'—'}</InlineTransactionCell></dd></div></dl>;
}
