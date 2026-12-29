'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Dialog} from '@base-ui/react/dialog';
import {useT} from '@/lib/i18n/provider';
import {removePensionEventAction,readPensionsAction} from '@/app/actions/irish-pension';
import {backdropClass,centeredPopupClass,secondaryButtonClass} from './edit-dialogs';
export function PensionDeleteDialog({assetId,eventId,role,revision,onClose,onSaved}:{assetId:string;eventId:string;role?:'employee'|'avc'|'employer'|null;revision:string;onClose:()=>void;onSaved?:()=>void}){
 const tr=useT(),router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function remove(){setBusy(true);try{const state=await readPensionsAction(),result=await removePensionEventAction({portfolioId:state.portfolioId,assetId,eventId,role,expectedRevision:revision});if(!result.ok){setError(result.message);return;}onClose();onSaved?.();router.refresh();}catch{setError('Could not save this pension.');}finally{setBusy(false);}}
 return <Dialog.Root open onOpenChange={v=>{if(!v&&!busy)onClose();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr('Delete pension record?')}</Dialog.Title><Dialog.Description className="mt-2 text-xs text-muted-foreground">{tr('The recorded balance and annual contribution totals will be recalculated. Gross annual earnings, including any received bonus, will not be changed.')}</Dialog.Description>{error?<p role="alert" className="mt-3 text-xs text-destructive">{tr.error(error)}</p>:null}<div className="mt-5 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={onClose}>{tr('Cancel')}</button><button className={`${secondaryButtonClass} text-destructive`} disabled={busy} onClick={()=>void remove()}>{tr('Delete')}</button></div></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
