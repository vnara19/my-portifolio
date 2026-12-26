"use client";
import {useT} from '@/lib/i18n/provider';
import {cn} from '@/lib/utils';
import {TransactionFileControls} from './transaction-file-controls';
export function WorkspaceRecordsTabs({value,onChange}:{value:'holdings'|'transactions';onChange:(value:'holdings'|'transactions')=>void}){
 const tr=useT();
 return <div className="mt-3 flex items-center justify-between gap-2 border-b border-border/70" data-testid="workspace-record-navigation">
  <div role="tablist" aria-label={tr('Portfolio records')} className="flex min-w-0 gap-5" onKeyDown={event=>{
   if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
    event.preventDefault();const next=event.key==='Home'?'holdings':event.key==='End'?'transactions':value==='holdings'?'transactions':'holdings';
    onChange(next);document.getElementById(`workspace-${next}-tab`)?.focus();
   }
  }}>
   {([['holdings','Holdings'],['transactions','Transactions']] as const).map(([key,label])=><button key={key} id={`workspace-${key}-tab`} role="tab" type="button" aria-selected={value===key} aria-controls={`workspace-${key}-panel`} tabIndex={value===key?0:-1} onClick={()=>onChange(key)} className={cn('-mb-px border-b-2 px-1 py-2.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',value===key?'border-primary text-foreground':'border-transparent text-muted-foreground hover:text-foreground')}>{tr(label)}</button>)}
  </div>
  {value==='transactions'?<TransactionFileControls/>:null}
 </div>;
}
