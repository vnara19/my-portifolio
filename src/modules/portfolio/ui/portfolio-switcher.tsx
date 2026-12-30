'use client';
import {Picker} from '@/components/ui/picker';
import {useCallback,useEffect,useState,useTransition} from 'react';
import {Menu} from '@base-ui/react/menu';
import {Dialog} from '@base-ui/react/dialog';
import {CaretDownIcon,CopyIcon,TrashIcon,PlusIcon,CheckIcon,XIcon,PencilSimpleIcon} from '@phosphor-icons/react/dist/ssr';
import {useT} from '@/lib/i18n/provider';
import {switchPortfolioAction,createPortfolioAction,copyPortfolioAction,deletePortfolioAction,updatePortfolioAction,readPortfolioEditAction} from '@/app/actions/portfolios';
import {confirmDiscardChanges} from '@/components/product/unsaved-changes';
import {showAppToast} from '@/components/product/app-toaster';
import {Field,inputClass,primaryButtonClass,secondaryButtonClass,backdropClass} from './edit-dialogs';
import {CASH_CURRENCIES,type CashCurrency} from '../domain/cash-ledger';
type Choice={id:string;name:string};
type Settings={reportingCurrency:CashCurrency;enabledCurrencies:CashCurrency[];benchmark:string;riskFreeRate:number;locked:CashCurrency[]};
export function PortfolioSwitcher({current,portfolios,settings}:{current:Choice;portfolios:Choice[];settings:Settings}){
 const tr=useT(),[mode,setMode]=useState<'new'|'copy'|'delete'|'edit'|null>(null),[busy,start]=useTransition(),[name,setName]=useState(''),[error,setError]=useState('');
 const [currency,setCurrency]=useState<CashCurrency>('USD'),[enabled,setEnabled]=useState<CashCurrency[]>(['USD']),[benchmark,setBenchmark]=useState('SP500'),[rate,setRate]=useState('2');
 const [locked,setLocked]=useState(settings.locked);
 const item='flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-xs outline-none data-highlighted:bg-primary/10 data-highlighted:text-primary data-disabled:opacity-40';
 const navigate=()=>{const p=window.location.pathname;window.location.assign(['/','/analysis','/posicoes','/configuracao','/posicoes/cotacoes'].includes(p)?p:'/posicoes');};
 const open=useCallback((next:typeof mode)=>{
  if(!confirmDiscardChanges())return;
  if(next==='edit'){
   start(async()=>{try{const result=await readPortfolioEditAction(current.id);if(!result.ok){showAppToast({tone:'error',title:result.message});return;}setLocked(result.settings.locked);setEnabled(result.settings.enabled);setCurrency(settings.reportingCurrency);setBenchmark(settings.benchmark);setRate(String(settings.riskFreeRate));setName(current.name);setError('');setMode('edit');}catch{showAppToast({tone:'error',title:'Could not update the portfolio. Please try again.'});}});return;
  }
  setMode(next);setName(next==='copy'?`${current.name} ${tr('Copy')}`:'');setError('');
  if(next==='new'){setCurrency('USD');setEnabled(['USD']);setBenchmark('SP500');setRate('2');}
 },[current.id,current.name,settings,start,tr]);
 useEffect(()=>{
  const edit=()=>{if(!busy)open('edit');};
  window.addEventListener('portfolio-edit-request',edit);
  return()=>window.removeEventListener('portfolio-edit-request',edit);
 },[open,busy]);
 const change=(id:string)=>{if(id===current.id||!confirmDiscardChanges())return;start(async()=>{try{const result=await switchPortfolioAction(id);if(result.ok)navigate();else showAppToast({tone:'error',title:result.message});}catch{showAppToast({tone:'error',title:'Could not update the portfolio. Please try again.'});}});};
 const submit=()=>start(async()=>{setError('');try{
  const result=mode==='delete'?await deletePortfolioAction(current.id,name):mode==='copy'?await copyPortfolioAction(name):mode==='edit'?await updatePortfolioAction({name,reportingCurrency:currency,enabledCurrencies:enabled,benchmark,riskFreeRate:Number(rate.replace(',','.'))},current.id):await createPortfolioAction({name,reportingCurrency:currency,enabledCurrencies:enabled,benchmark,riskFreeRate:Number(rate.replace(',','.'))});
  if(result.ok)navigate();else setError(result.message);
 }catch{setError('Could not update the portfolio. Please try again.');}});
 return <><Menu.Root><Menu.Trigger aria-label={tr('Select Portfolio')} disabled={busy} className="inline-flex h-9 min-w-0 max-w-24 items-center gap-1 rounded-lg px-1 text-xs font-semibold outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring sm:max-w-48 sm:px-2 sm:text-sm"><span className="truncate">{current.name}</span><CaretDownIcon aria-hidden size={12} className="shrink-0"/></Menu.Trigger><Menu.Portal><Menu.Positioner align="start" sideOffset={8} className="z-50"><Menu.Popup className="w-60 rounded-xl border border-border bg-card p-1.5 shadow-xl outline-none"><p className="px-3 py-2 text-[10px] uppercase tracking-wide text-muted-foreground">{tr('Your Portfolios')}</p>{portfolios.map(p=><Menu.Item key={p.id} className={item} onClick={()=>change(p.id)}>{p.name}{p.id===current.id?<CheckIcon aria-hidden size={13} className="ml-auto text-primary"/>:null}</Menu.Item>)}<Menu.Separator className="my-1 border-t border-border"/><Menu.Item className={item} onClick={()=>open('edit')}><PencilSimpleIcon aria-hidden size={15}/>{tr('Edit Portfolio')}</Menu.Item><Menu.Item className={item} disabled={portfolios.length>=2} onClick={()=>open('copy')}><CopyIcon aria-hidden size={15}/>{tr('Make a Copy')}</Menu.Item><Menu.Item className={item} disabled={portfolios.length<2} onClick={()=>open('delete')}><TrashIcon aria-hidden size={15}/>{tr('Delete Portfolio')}</Menu.Item><Menu.Item className={item} disabled={portfolios.length>=2} onClick={()=>open('new')}><PlusIcon aria-hidden size={15}/>{tr('Create New Portfolio')}</Menu.Item>{portfolios.length>=2?<p className="px-3 py-2 text-[10px] text-muted-foreground">{tr('You can have up to two portfolios.')}</p>:null}</Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>
 <Dialog.Root open={mode!==null} onOpenChange={open=>{if(!open&&!busy)setMode(null);}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl outline-none"><div className="flex items-center justify-between gap-3"><Dialog.Title className="text-base font-semibold">{tr(mode==='delete'?'Delete Portfolio':mode==='copy'?'Make a Copy':mode==='edit'?'Edit Portfolio':'Create New Portfolio')}</Dialog.Title><Dialog.Close disabled={busy} aria-label={tr('Close')} className="grid size-8 place-items-center rounded-lg hover:bg-muted"><XIcon size={16}/></Dialog.Close></div>
 <Dialog.Description className="mt-2 text-xs text-muted-foreground">{tr(mode==='delete'?'This permanently deletes this portfolio and its history. Enter its name to confirm.':mode==='copy'?'Copies investments, history and settings. Connections are not copied.':mode==='edit'?'Update this portfolio’s settings.':'Start with an empty portfolio.')}</Dialog.Description>
 {mode==='delete'?<p className="mt-3 text-sm font-medium">{current.name}</p>:null}
 <form className="mt-4 space-y-4" onSubmit={event=>{event.preventDefault();submit();}}><Field label={tr('Portfolio Name')}><input aria-label={tr('Portfolio Name')} value={name} onChange={event=>setName(event.target.value)} className={inputClass} required maxLength={80} disabled={busy}/></Field>
 {mode==='new'||mode==='edit'?<><Field label={tr('Portfolio Currency')}><Picker aria-label={tr('Portfolio Currency')} value={currency} disabled={busy} options={CASH_CURRENCIES.map(code=>({value:code,label:code}))} onValueChange={value=>{const code=value as CashCurrency;setCurrency(code);setEnabled(old=>old.includes(code)?old:[...old,code]);}}/></Field><fieldset><legend className="text-xs font-medium">{tr('Enabled Currencies')}</legend><div className="mt-2 flex gap-5">{CASH_CURRENCIES.map(code=><label key={code} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={enabled.includes(code)} disabled={busy||code===currency||mode==='edit'&&locked.includes(code)} onChange={event=>setEnabled(old=>event.target.checked?[...old,code]:old.filter(c=>c!==code))} className="accent-primary"/>{code}{mode==='edit'&&locked.includes(code)?<span className="text-[10px] text-muted-foreground">{tr('In use')}</span>:null}</label>)}</div></fieldset><div className="grid grid-cols-2 gap-3"><Field label={tr('Benchmark')}><Picker value={benchmark} disabled={busy} onValueChange={setBenchmark} aria-label={tr('Benchmark')} options={[{value:'SP500',label:'S&P 500'},...(enabled.includes('BRL')?[{value:'CDI',label:'CDI'}]:[]),{value:'USD',label:'US Dollar'}]}/></Field><Field label={tr('Risk-Free Rate (% per year)')}><input aria-label={tr('Risk-Free Rate')} value={rate} onChange={e=>setRate(e.target.value)} className={inputClass} inputMode="decimal" disabled={busy} required/></Field></div></>:null}
 {error?<p role="alert" className="text-xs text-destructive">{tr.error(error)}</p>:null}<div className="flex justify-end gap-2 pt-1"><Dialog.Close disabled={busy} className={secondaryButtonClass}>{tr('Cancel')}</Dialog.Close><button disabled={busy||!name.trim()||mode==='delete'&&name!==current.name} type="submit" className={mode==='delete'?`${secondaryButtonClass} text-destructive`:primaryButtonClass}>{busy?tr('Saving…'):tr(mode==='delete'?'Delete Portfolio':mode==='copy'?'Make a Copy':mode==='edit'?'Save Portfolio':'Create Portfolio')}</button></div></form>
 </Dialog.Popup></Dialog.Portal></Dialog.Root></>;
}
