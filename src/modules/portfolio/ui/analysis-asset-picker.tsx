'use client';
import {useEffect,useRef,useState} from 'react';
import {CaretDownIcon,SlidersHorizontalIcon} from '@phosphor-icons/react/dist/ssr';
import {Popover} from '@base-ui/react/popover';
import {useT} from '@/lib/i18n/provider';
import type {AnalysisSeriesEntry} from './analysis-series-legend';
/** Controlled hover closes even after a mouse click; keyboard and touch retain Popover dismissal. */
export function AnalysisAssetPicker({assets,visible,onToggle}:{assets:AnalysisSeriesEntry[];visible:Set<string>;onToggle:(id:string)=>void}){
 const tr=useT(),[search,setSearch]=useState(''),[open,setOpen]=useState(false);
 const closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const cancelClose=()=>{if(closeTimer.current!==null){clearTimeout(closeTimer.current);closeTimer.current=null;}};
 const enter=()=>{cancelClose();setOpen(true);};
 const leave=()=>{cancelClose();closeTimer.current=setTimeout(()=>setOpen(false),160);};
 useEffect(()=>()=>{if(closeTimer.current!==null)clearTimeout(closeTimer.current);},[]);
 useEffect(()=>{if(!open)return;const close=()=>setOpen(false);const exit=(event:MouseEvent)=>{if(!event.relatedTarget)close();};window.addEventListener('blur',close);document.addEventListener('mouseout',exit);return()=>{window.removeEventListener('blur',close);document.removeEventListener('mouseout',exit);};},[open]);
 return <Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger onMouseEnter={enter} onMouseLeave={leave} className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium hover:border-primary/40 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><SlidersHorizontalIcon aria-hidden size={13}/>{tr('Compare Assets')} ({assets.filter(a=>visible.has(a.id)).length})<CaretDownIcon aria-hidden size={12}/></Popover.Trigger><Popover.Portal><Popover.Positioner onMouseEnter={cancelClose} onMouseLeave={leave} side="top" align="end" sideOffset={8} collisionPadding={16} className="z-50"><Popover.Popup initialFocus={method=>method==='keyboard'} finalFocus={method=>method==='keyboard'} className="w-72 max-w-[85vw] rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl outline-none"><input aria-label={tr('Search Assets')} placeholder={tr('Search Assets')} value={search} onChange={e=>setSearch(e.target.value)} className="mb-2 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"/><div className="max-h-56 overflow-y-auto overscroll-contain">{assets.filter(a=>a.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(a=><button type="button" role="checkbox" aria-checked={visible.has(a.id)} key={a.id} onClick={()=>onToggle(a.id)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><span aria-hidden className="size-2 rounded-full border" style={{borderColor:a.color,backgroundColor:visible.has(a.id)?a.color:'transparent'}}/>{a.name}</button>)}</div></Popover.Popup></Popover.Positioner></Popover.Portal></Popover.Root>;
}
