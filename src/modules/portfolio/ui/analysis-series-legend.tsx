"use client";
import { useT } from "@/lib/i18n/provider";

import {useMemo,useState} from 'react';
import {AnalysisAssetPicker} from './analysis-asset-picker';
import {useBenchmarkLabel} from "./benchmark-context";
export const ANALYSIS_BASE_SERIES=[{id:'portfolio',name:'Portfolio',color:'#12b5a5'},{id:'benchmark',name:"S&P 500",color:'#a1a1aa'}];
export function useAnalysisBaseSeries(){const label=useBenchmarkLabel();return useMemo(()=>ANALYSIS_BASE_SERIES.map(entry=>entry.id==="benchmark"?{...entry,name:label}:entry),[label]);}
export type AnalysisSeriesEntry={id:string;name:string;color:string};
/** Shared line visibility and temporary hover/focus details for every series. */
export function useAnalysisSeriesSelection(fixedBase=false){
 const [visible,setVisible]=useState(()=>new Set(['portfolio','benchmark']));
 const [previewId,setPreviewId]=useState<string|null>(null);
 const [touchDetailId,setTouchDetailId]=useState<string|null>(null);
 const toggle=(id:string)=>{
  setTouchDetailId(null);
  if(fixedBase&&ANALYSIS_BASE_SERIES.some(entry=>entry.id===id))return;
  setPreviewId(null);
  setVisible(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next;});
 };
 return {visible,detailId:previewId??touchDetailId,touchDetailId,setPreviewId,setTouchDetailId,toggle};
}
export function AnalysisSeriesLegend({entries,available,selection,label,metric,compact=false}:{entries:AnalysisSeriesEntry[];available:Set<string>;selection:ReturnType<typeof useAnalysisSeriesSelection>;label:string;metric:string;compact?:boolean}){
 const tr = useT();
 const shown=compact?entries.filter(e=>ANALYSIS_BASE_SERIES.some(b=>b.id===e.id)||selection.visible.has(e.id)):entries;

 return <div role="group" aria-label={tr(label)} className="analysis-series-legend mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-border/50 pt-3">
    {shown.map(entry=>{
     const base=ANALYSIS_BASE_SERIES.some(series=>series.id===entry.id);
     return <span key={entry.id} className="inline-flex min-w-0 max-w-full items-center">
      <button type="button" aria-pressed={selection.visible.has(entry.id)} title={`${entry.name}${selection.visible.has(entry.id)&&!available.has(entry.id)?' · Not enough data for this period.':''}`} onClick={()=>selection.toggle(entry.id)}
       onPointerEnter={event=>{if(event.pointerType==='mouse')selection.setPreviewId(entry.id);}}
       onPointerLeave={()=>{selection.setPreviewId(null);}}
       onPointerDown={event=>{if(event.pointerType==='touch')selection.setPreviewId(null);}}
       onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))selection.setPreviewId(entry.id);}}
       onBlur={()=>{selection.setPreviewId(null);}}
       onKeyDown={event=>{if(event.key==='Escape'){selection.setPreviewId(null);selection.setTouchDetailId(null);}}}
       className={`flex min-h-8 min-w-0 max-w-full touch-manipulation select-none items-center gap-1.5 rounded px-1 text-left text-xs leading-5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary ${selection.visible.has(entry.id) ? 'text-foreground' : 'text-muted-foreground'}`}>
       <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border" style={{borderColor:entry.color,backgroundColor:selection.visible.has(entry.id)?entry.color:'transparent'}}/><span className="min-w-0 break-words">{base ? tr(entry.name) : entry.name}</span>
      </button>
      {<button type="button" aria-label={tr("{0} details for {1}", {"0": tr(metric), "1": base ? tr(entry.name) : entry.name})} aria-pressed={selection.touchDetailId===entry.id} onClick={()=>{selection.setPreviewId(null);selection.setTouchDetailId(previous=>previous===entry.id?null:entry.id);}} className="hidden min-h-9 min-w-9 shrink-0 touch-manipulation select-none items-center justify-center rounded text-muted-foreground active:bg-muted focus-visible:outline-2 focus-visible:outline-primary [@media(hover:none)]:inline-flex [@media(any-pointer:coarse)]:inline-flex"><span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-semibold">{tr("i")}</span></button>}
     </span>;
    })}
 {compact?<AnalysisAssetPicker assets={entries.filter(e=>!ANALYSIS_BASE_SERIES.some(b=>b.id===e.id))} visible={selection.visible} onToggle={selection.toggle}/>:null}
 </div>;
}
