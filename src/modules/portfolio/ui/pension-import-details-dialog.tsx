'use client';
import {useState} from 'react';
import {Dialog} from '@base-ui/react/dialog';
import {useT} from '@/lib/i18n/provider';
import {Picker} from '@/components/ui/picker';

import {pensionPlanTypes} from '../presentation/pension-plan-labels';
import {pensionDetailsSchema} from '../domain/irish-pension';
import type {TransactionImportRequest} from '../domain/transaction-import';
import {Field,backdropClass,centeredPopupClass,inputClass,primaryButtonClass,secondaryButtonClass} from './edit-dialogs';
type Details=NonNullable<TransactionImportRequest['pensions']>[string];
export function PensionImportDetailsDialog({symbol,onSave,onClose}:{symbol:string;onSave:(value:Details)=>void;onClose:()=>void}){
 const tr=useT(),[provider,setProvider]=useState(''),[planType,setType]=useState<Details['planType']>('workplace-unconfirmed'),[error,setError]=useState('');
 function save(e:React.FormEvent){e.preventDefault();const result=pensionDetailsSchema.safeParse({provider,planType});if(!result.success){setError('Complete the pension plan details before importing.');return;}onSave(result.data);}
 return <Dialog.Root open onOpenChange={v=>{if(!v)onClose();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><form onSubmit={save} className="space-y-4"><Dialog.Title className="text-base font-semibold">{symbol}</Dialog.Title><Dialog.Description className="text-xs text-muted-foreground">{tr('Complete only the missing details below.')}</Dialog.Description><Field label={tr('Provider')}><input required aria-label={tr('Provider')} className={`${inputClass} ${!provider?'border-destructive':''}`} value={provider} onChange={e=>setProvider(e.target.value)}/></Field><Field label={tr('Plan type')}><Picker value={planType} onValueChange={v=>setType(v as Details['planType'])} options={pensionPlanTypes.map(([value,label])=>({value,label:tr(label)}))}/></Field>{error?<p role="alert" className="text-xs text-destructive">{tr.error(error)}</p>:null}<footer className="flex justify-end gap-2"><button type="button" className={secondaryButtonClass} onClick={onClose}>{tr('Cancel')}</button><button className={primaryButtonClass}>{tr('Use Details')}</button></footer></form></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
