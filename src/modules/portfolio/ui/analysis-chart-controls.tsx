"use client";
import { useT } from "@/lib/i18n/provider";

import { DRAWDOWN_PERIODS, type DrawdownPeriod } from '../domain/drawdown';
import { RiskHelp } from './risk-help';
export type AnalysisView='Chart'|'Table';
const button=(active:boolean)=>`rounded-full px-2.5 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary sm:px-3 ${active?'bg-primary/15 text-primary':'text-muted-foreground hover:text-foreground'}`;
export function AnalysisChartControls({title,help,view="Chart",onViewChange,period,onPeriodChange,periodLabel}:{title:string;help:string;view?:AnalysisView;onViewChange?:(view:AnalysisView)=>void;period:DrawdownPeriod;onPeriodChange:(period:DrawdownPeriod)=>void;periodLabel:string}){
 const tr = useT();

 return <div className={`analysis-controls ${onViewChange?'analysis-with-view':''} flex flex-wrap items-center justify-between gap-3`}>
  <div className="analysis-control-heading flex min-w-0 items-center gap-2"><h2 className="text-base font-semibold">{tr(title)}</h2><RiskHelp name={tr(title)}>{tr(help)}</RiskHelp></div>
  {onViewChange ? <div role="group" aria-label={tr("{0} view", {"0": String(title)})} className="analysis-view flex shrink-0 gap-1 rounded-full border border-border p-1">{(['Chart','Table'] as const).map(option=><button type="button" key={option} aria-pressed={view===option} className={button(view===option)} onClick={e=>{const panel=e.currentTarget.closest('section');onViewChange(option);if(option==='Chart'&&view==='Table')requestAnimationFrame(()=>panel?.scrollIntoView({block:'end',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));}}>{tr(option)}</button>)}</div> : null}
  {view==='Chart' ? <div role="group" aria-label={tr(periodLabel)} className="analysis-periods ml-auto flex max-w-full flex-wrap gap-0.5 rounded-full border border-border p-1 sm:gap-1">{DRAWDOWN_PERIODS.map(option=><button type="button" key={option} aria-pressed={period===option} className={button(period===option)} onClick={()=>onPeriodChange(option)}>{tr(option)}</button>)}</div> : null}
 </div>;
}
export type AnalysisSummaryRow={id?:string;color?:string;label:string;values:(number|null)[]};
const number=(value:number|null)=>value===null?'—':`${(Math.abs(value)<1e-8?0:value).toFixed(2)}%`;
/** One comparison table with a pinned label column and horizontal scrolling on phones. */
export function AnalysisSummaryTable({rows,caption}:{rows:AnalysisSummaryRow[];caption:string}){
 const tr = useT();

 return <div className="mt-5 min-w-0 overflow-x-auto rounded-xl border border-border">
  <table className="pinned-data-table w-full min-w-[720px] table-fixed text-xs sm:min-w-0"><caption className="sr-only">{tr(caption)}</caption><thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="max-sm:sticky max-sm:left-0 max-sm:z-10 w-[130px] max-sm:bg-card px-3 py-3 text-left sm:w-[25%]">{tr("Metric")}</th>{DRAWDOWN_PERIODS.map(period=><th scope="col" key={period} className="px-2 py-3 text-right">{tr(period)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id??row.label} className="border-t border-border"><th scope="row" className="max-sm:sticky max-sm:left-0 max-sm:z-10 max-sm:bg-card px-3 py-3 text-left font-medium"><span className="inline-flex items-center gap-2">{row.color ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{backgroundColor:row.color}}/> : null}{!row.id || ["portfolio","benchmark"].includes(row.id) ? tr(row.label) : row.label}</span></th>{row.values.map((value,i)=><td key={i} className="px-2 py-3 text-right font-mono tabular-nums">{number(value)}</td>)}</tr>)}</tbody></table>

 </div>;
}
