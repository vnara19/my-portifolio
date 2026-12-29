"use client";
import {FieldFeedbackProvider} from './field-feedback';
import {RiskHelp} from './risk-help';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog} from '@base-ui/react/dialog';
import {useT} from '@/lib/i18n/provider';
import {addStockSplitAction} from '@/app/actions/edit-month';
import {Picker} from '@/components/ui/picker';
import type {DividendAsset} from '../domain/dividends';
import {splitEligible,splitFactor} from '../domain/stock-split';
import {Field,backdropClass,centeredPopupClass,primaryButtonClass,secondaryButtonClass,inputClass} from './edit-dialogs';
export function StockSplitDialog({assets,onClose}:{assets:DividendAsset[];onClose:()=>void}){
 const tr=useT(),router=useRouter();const eligible=assets.filter(a=>splitEligible(a.assetType));
 const [assetId,setAsset]=useState<string|null>(null),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[ratio,setRatio]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const parts=ratio.split(':').map(s=>s.trim());let valid=false;try{valid=parts.length===2&&!!splitFactor(parts[0],parts[1]);}catch{}
 return <Dialog.Root open onOpenChange={open=>{if(!open&&!busy)onClose();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={`${centeredPopupClass} max-w-md`}><Dialog.Title className="text-base font-semibold">{tr('Add Split')}</Dialog.Title><Dialog.Description className="sr-only">{tr('Add Split')}</Dialog.Description><FieldFeedbackProvider fields={{Asset:{valid:Boolean(assetId)},Date:{valid:/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date>='2000-01-01'&&date<=new Date().toISOString().slice(0,10)},Ratio:{valid}}}><form className="mt-4 space-y-4" onSubmit={async event=>{event.preventDefault();if(!assetId||!valid||busy)return;setBusy(true);try{const result=await addStockSplitAction({assetId,date,numerator:parts[0],denominator:parts[1],note});if(result.ok){onClose();router.refresh();}else setError(tr.error(result.message));}catch{setError(tr('Could not save. Try again.'));}finally{setBusy(false);}}}>
 <Field label={tr('Asset')}><Picker aria-label={tr('Split asset')} value={assetId} onValueChange={setAsset} options={eligible.map(a=>({value:a.id,label:`${a.symbol} · ${a.name}`}))}/></Field>
 <div className="grid grid-cols-2 gap-3"><Field label={tr('Date')}><input aria-label={tr('Split date')} type="date" min="2000-01-01" max={new Date().toISOString().slice(0,10)} required value={date} onChange={e=>setDate(e.target.value)} className={inputClass}/></Field><Field label={tr('Ratio')} help={<RiskHelp compact name={tr('Ratio')}>{tr('Quantity after and before split')}</RiskHelp>}><input aria-label={tr('Split ratio')} placeholder="2:1" required value={ratio} onChange={e=>setRatio(e.target.value)} className={inputClass}/></Field></div>
 <Field label={tr('Notes')}><textarea aria-label={tr('Split notes')} maxLength={128} value={note} onChange={e=>setNote(e.target.value)} className={`${inputClass} min-h-20`}/></Field>{error?<p role="alert" className="text-xs text-destructive">{error}</p>:null}<footer className="flex justify-end gap-2"><button type="button" disabled={busy} onClick={onClose} className={secondaryButtonClass}>{tr('Cancel')}</button><button type="submit" disabled={busy||!assetId||!valid} className={primaryButtonClass}>{tr(busy?'Saving…':'Save')}</button></footer></form></FieldFeedbackProvider></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
