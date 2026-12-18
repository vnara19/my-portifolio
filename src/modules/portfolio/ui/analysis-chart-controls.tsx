"use client";
import { useT } from "@/lib/i18n/provider";

import { DRAWDOWN_PERIODS, type DrawdownPeriod } from '../domain/drawdown';
import { RiskHelp } from './risk-help';
export type AnalysisView='Chart'|'Table';
const button=(active:boolean)=>`rounded-full px-2.5 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary sm:px-3 ${active?'bg-primary/15 text-primary':'text-muted-foreground hover:text-foreground'}`;
export function AnalysisChartControls({title,help,view="Chart",onViewChange,period,onPeriodChange,periodLabel}:{title:string;help:string;view?:AnalysisView;onViewChange?:(view:AnalysisView)=>void;period:DrawdownPeriod;onPeriodChange:(period:DrawdownPeriod)=>void;periodLabel:string}){
 const tr = useT();

 return <div className="flex flex-wrap items-center justify-between gap-3">
  <div className="flex max-w-full flex-wrap items-center gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr(title)}</h2><RiskHelp name={tr(title)}>{tr(help)}</RiskHelp></div>{onViewChange ? <div role="group" aria-label={tr("{0} view", {"0": String(title)})} className="flex shrink-0 gap-1 rounded-full border border-border p-1">{(['Chart','Table'] as const).map(option=><button type="button" key={option} aria-pressed={view===option} className={button(view===option)} onClick={()=>onViewChange(option)}>{tr(option)}</button>)}</div> : null}</div>
  {view==='Chart' ? <div role="group" aria-label={tr(periodLabel)} className="ml-auto flex max-w-full flex-wrap gap-0.5 rounded-full border border-border p-1 sm:gap-1">{DRAWDOWN_PERIODS.map(option=><button type="button" key={option} aria-pressed={period===option} className={button(period===option)} onClick={()=>onPeriodChange(option)}>{tr(option)}</button>)}</div> : null}
 </div>;
}
export type AnalysisSummaryRow={id?:string;color?:string;label:string;values:(number|null)[]};
const number=(value:number|null)=>value===null?'—':`${(Math.abs(value)<1e-8?0:value).toFixed(2)}%`;
/** Wide comparison on desktop; the same data stacked by period on narrow screens. */
export function AnalysisSummaryTable({rows,caption}:{rows:AnalysisSummaryRow[];caption:string}){
 const tr = useT();

 return <div className="mt-5 min-w-0 overflow-hidden rounded-xl border border-border">
  <table className="hidden w-full table-fixed text-xs sm:table"><caption className="sr-only">{tr(caption)}</caption><thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="w-[25%] px-3 py-3 text-left">{tr("Metric")}</th>{DRAWDOWN_PERIODS.map(period=><th scope="col" key={period} className="px-2 py-3 text-right">{tr(period)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id??row.label} className="border-t border-border"><th scope="row" className="px-3 py-3 text-left font-medium"><span className="inline-flex items-center gap-2">{row.color ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{backgroundColor:row.color}}/> : null}{!row.id || ["portfolio","benchmark"].includes(row.id) ? tr(row.label) : row.label}</span></th>{row.values.map((value,i)=><td key={i} className="px-2 py-3 text-right font-mono tabular-nums">{number(value)}</td>)}</tr>)}</tbody></table>
  <table className="w-full table-fixed text-[11px] sm:hidden"><caption className="sr-only">{tr(caption)}</caption><colgroup><col className="w-[70%]"/><col className="w-[30%]"/></colgroup>{DRAWDOWN_PERIODS.map((period,i)=><tbody key={period}><tr className="border-t border-border bg-muted/40"><th scope="rowgroup" colSpan={2} className="px-3 py-2 text-left font-semibold">{tr(period)}</th></tr>{rows.map(row=><tr key={row.id??row.label} className="border-t border-border/50"><th scope="row" className="px-3 py-2 text-left font-medium"><span className="inline-flex items-center gap-2">{row.color ? <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{backgroundColor:row.color}}/> : null}{!row.id || ["portfolio","benchmark"].includes(row.id) ? tr(row.label) : row.label}</span></th><td className="px-3 py-2 text-right font-mono tabular-nums">{number(row.values[i])}</td></tr>)}</tbody>)}</table>
 </div>;
}
