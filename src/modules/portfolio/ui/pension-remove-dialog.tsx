'use client';
import {useEffect,useState} from 'react';
import {Dialog} from '@base-ui/react/dialog';
import {useT} from '@/lib/i18n/provider';
import {readPensionsAction,removePensionPlanAction} from '@/app/actions/irish-pension';
import {backdropClass,centeredPopupClass,secondaryButtonClass} from './edit-dialogs';
export function PensionRemoveDialog({assetId,onClose,onRemoved}:{assetId:string;onClose:()=>void;onRemoved:()=>void}){
 const tr=useT(),[state,setState]=useState<Awaited<ReturnType<typeof readPensionsAction>>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;readPensionsAction().then(result=>{if(active)setState(result);}).catch(()=>{if(active)setError('Could not load pension plans.');});return()=>{active=false;};},[]);
 const plan=state?.plans.find(p=>p.id===assetId);
 async function remove(){if(!state||!plan||busy)return;setBusy(true);try{const result=await removePensionPlanAction({portfolioId:state.portfolioId,assetId,expectedRevision:plan.revision});if(result.ok)onRemoved();else setError(result.message);}catch{setError('Could not save this pension.');}finally{setBusy(false);}}
 return <Dialog.Root open onOpenChange={v=>{if(!v&&!busy)onClose();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr('Remove')} {plan?.name??tr('Pension')}?</Dialog.Title><Dialog.Description className="mt-2 text-xs leading-relaxed text-muted-foreground">{tr('Removes this pension and its recorded history from this portfolio. Cash balances and copies in other portfolios stay unchanged. This does not withdraw money from your provider.')}</Dialog.Description>{error?<p role="alert" className="mt-3 text-xs text-destructive">{tr.error(error)}</p>:null}<footer className="mt-5 flex justify-end gap-2"><button className={secondaryButtonClass} disabled={busy} onClick={onClose}>{tr('Cancel')}</button><button className={`${secondaryButtonClass} text-destructive`} disabled={busy||!plan} onClick={()=>void remove()}>{tr(busy?'Removing…':'Remove')}</button></footer></Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
