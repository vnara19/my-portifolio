"use client";
import {RiskHelp} from "./risk-help";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import {countryExposureAt} from "../domain/country-exposure";
import {usePublicExposures} from "./use-public-exposures";
import { useReportingCurrency } from "./reporting-currency-context";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PortfolioDistribution, DistributionRow } from "../domain/portfolio-distribution";
import { buildPortfolioDistribution } from "../domain/portfolio-distribution";
import type { SectorExposure } from "../domain/sector-exposure";
import {distributionLabelBox} from "../presentation/distribution-label-layout";
import { displayMaturityDate } from "../presentation/position-display";

import { cn } from "@/lib/utils";

const VIEWS = [{key:"assets",label:"Assets",column:"Asset"},{key:"classes",label:"Asset Classes",column:"Asset Class"},{key:"products",label:"Product Types",column:"Product Type"},{key:"sectors",label:"Sectors",column:"Sector"},{key:"countries",label:"Countries",column:"Country"},{key:"maturities",label:"Maturity",column:"Maturity"},{key:"fixedIncomeSectors",label:"Fixed Income Sectors",column:"Sector"},{key:"currencies",label:"Currency",column:"Currency"}] as const;
const formatSharePercent=(value:number)=>`${value.toFixed(2)}%`;
const svgCoordinate=(value:number)=>Number(value.toFixed(3));
const point=(angle:number,radius:number)=>({x:svgCoordinate(260+Math.cos(angle)*radius),y:svgCoordinate(260+Math.sin(angle)*radius)});

const RING_RADIUS = 196;
const CHART_LEFT = -118;
const CHART_TOP = -32;
const CHART_WIDTH = 756;
const CHART_HEIGHT = 584;

export function PortfolioDistributionPanel({data,asOf}:{data:PortfolioDistribution;asOf?:string}) {
 const { formatCurrency } = useFormatters();

 const tr = useT();

  const currency = useReportingCurrency();
  const [view,setView]=useState<typeof VIEWS[number]["key"]>("assets");
  const [hover,setHover]=useState<string|null>(null);
  const [sectorLoading,setSectorLoading]=useState(false);
  const [live,setLive]=useState<{asOf:string;exposures:Record<string,SectorExposure|null>}|null>(null);
  const symbols=JSON.stringify([...new Set(data.assets.flatMap(row=>row.sectorSymbol?[row.sectorSymbol]:[]))].sort());
  const stocks=JSON.stringify(data.assets.filter(row=>row.countrySecurity?.kind==="stock").map(row=>row.sectorSymbol).filter(Boolean).sort());
  useEffect(()=>{
    if(view!=="sectors"||!asOf||asOf!==new Date().toISOString().slice(0,10)||symbols==="[]")return;
    const controller=new AbortController();
    const load=async()=>{setSectorLoading(true);try{
      const response=await fetch("/api/quotes/sectors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({symbols:JSON.parse(symbols),stocks:JSON.parse(stocks)}),signal:controller.signal});
      if(!response.ok)return;
      const result=await response.json() as {exposures:Record<string,SectorExposure|null>};
      if(!controller.signal.aborted)setLive({asOf,exposures:result.exposures});
    }catch{/* Preserve reviewed exposure when the composition provider is unavailable. */}finally{if(!controller.signal.aborted)setSectorLoading(false);}};
    void load();const timer=setInterval(()=>{if(document.visibilityState==="visible")void load();},60*60_000);
    return()=>{controller.abort();clearInterval(timer);};
  },[view,asOf,symbols,stocks]);
  const securities=useMemo(()=>data.assets.flatMap(row=>row.countrySecurity?[{...row.countrySecurity,income:!!row.income}]:[]),[data]);
  const publicData=usePublicExposures(securities,asOf);
  const liveSectors=buildPortfolioDistribution(data.assets.map(row=>{
    const candidate=row.sectorSymbol&&live&&live.asOf===asOf?live.exposures[row.sectorSymbol]:null;
    const valid=candidate?.sources.some(source=>source.retrievedAt&&Date.now()-Date.parse(source.retrievedAt)<7*86400_000);
    return {assetId:row.key,label:row.label,assetClass:"",productType:"",currency,valueUsd:row.valueUsd,unrealizedGainUsd:row.unrealizedGainUsd,income:row.income,incomeExposure:row.countrySecurity?publicData.values[row.countrySecurity.symbol]?.fixedIncome??undefined:row.incomeExposure,maturityDate:row.maturityDate,sectorExposure:valid?candidate!:row.sectorExposure};
  }),asOf).sectors;
  const publicDistribution=useMemo(()=>buildPortfolioDistribution(data.assets.map(row=>({
    assetId:row.key,label:row.label,assetClass:"",productType:"",currency,valueUsd:row.valueUsd,unrealizedGainUsd:null,maturityDate:row.maturityDate,income:row.income,
    incomeExposure:row.countrySecurity?publicData.values[row.countrySecurity.symbol]?.fixedIncome??undefined:undefined,
    countryExposure:countryExposureAt(row.countrySecurity?publicData.values[row.countrySecurity.symbol]?.countries:row.countryExposure,asOf??new Date().toISOString().slice(0,10))??undefined,
  })),asOf),[data,publicData.values,currency,asOf]);
  const incomeView=view==="maturities"||view==="fixedIncomeSectors";
  const publicView=incomeView||view==="countries";
  const loadingPublic=publicView&&!publicData.ready&&(view==="countries"||data.assets.some(row=>row.income?.kind==="fund"&&row.countrySecurity));
  const rows=view==="sectors"?(liveSectors??data.sectors):publicView?publicDistribution[view as "countries"|"maturities"|"fixedIncomeSectors"]:data[view as "assets"|"classes"|"products"|"currencies"];
  const displayLabel=(row: DistributionRow) => view === "assets" && !row.key.startsWith("cash:") ? row.label : tr(row.label);
  const active=rows.find(row=>row.key===hover);
  const maturity=active&&view==="assets"?displayMaturityDate(active.maturityDate):null;
  const tooltipName=active?maturity?`${displayLabel(active).replace(new RegExp(`\\s*${active.maturityDate!.slice(0,4)}$`)," ").trim()} — ${maturity}`:displayLabel(active):"";
  const selected=VIEWS.find(item=>item.key===view)!;
  const slices=useMemo(()=>{const slices:{row:DistributionRow;start:number;middle:number}[]=[];for(const row of rows){const previous=slices.at(-1),start=previous?previous.start+previous.row.share/100*Math.PI*2:-Math.PI/2;slices.push({row,start,middle:start+row.share/100*Math.PI});}return slices;},[rows]);
  const chartRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const measure = () => {
      const bounds=chart.getBoundingClientRect(),scale=bounds.width/CHART_WIDTH;
      if(!scale)return;
      const labels=[...chart.querySelectorAll<SVGForeignObjectElement>("[data-slice-label]")];
      for(const label of labels){
        const name=label.querySelector("span")!;
        const width=Math.min(220,Math.max(name.scrollWidth,name.getBoundingClientRect().width/scale));
        const height=name.getBoundingClientRect().height/scale;
        const box=distributionLabelBox(Number(label.dataset.sliceAngle),width,height);
        label.setAttribute("x",String(box.x));label.setAttribute("y",String(box.y));
        label.setAttribute("width",String(width));label.setAttribute("height",String(height));
      }
      const occupied: DOMRect[] = [];
      for(const label of labels){
        const box=label.getBoundingClientRect(),element=label.querySelector("span")!,name=element.getBoundingClientRect();
        const percentage=label.parentElement!.querySelector<SVGTextElement>("[data-slice-percentage]");
        const share=Number(label.dataset.sliceShare),available=2*RING_RADIUS*Math.sin(Math.PI*Math.min(share,50)/100);
        const fits=!!percentage&&percentage.getBBox().width<=available&&element.scrollWidth<=element.clientWidth+1&&name.height<=box.height+1&&
          name.left>=bounds.left&&name.right<=bounds.right&&name.top>=bounds.top&&name.bottom<=bounds.bottom&&
          !occupied.some(other=>name.left<other.right+3&&name.right+3>other.left&&name.top<other.bottom+3&&name.bottom+3>other.top);
        label.parentElement!.style.visibility=fits?"visible":"hidden";
        if(fits)occupied.push(name);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(chart);
    let active = true;
    void document.fonts.ready.then(() => { if (active) measure(); });
    return () => { active = false; observer.disconnect(); };
  }, [rows,tr]);
  const activeSlice=slices.find(slice=>slice.row.key===hover);
  const tooltipAnchor=activeSlice?point(activeSlice.middle,165):null;
  const activate=(row:DistributionRow)=>setHover(row.key);
  return <section id="alocacao" aria-labelledby="distribution-title" className="premium-panel mt-6 scroll-mt-32 rounded-[24px] p-5 sm:p-7">
    <div className="flex items-center gap-2"><h2 id="distribution-title" className="text-base font-semibold tracking-[-0.025em]">{tr("Portfolio Distribution")}</h2>{view==="countries"||view==="sectors"||((publicView)&&(incomeView?publicDistribution.incomeSources:publicDistribution.countrySources).some(source=>source.url?.startsWith("https://tickerinside.com/")))?<RiskHelp compact name={tr("Portfolio Distribution")}><p>{tr(view==="countries"?"Cash and cryptocurrencies are separate from issuer-country exposure. Fund and pension country exposure requires an underlying holdings breakdown.":view==="sectors"?"Prices do not identify sectors. Fund and pension sectors require a published holdings breakdown; missing data remains unavailable.":"Allocation data: TickerInside · CC BY 4.0")}</p>{(view==="sectors"||incomeView?publicDistribution.incomeSources:publicDistribution.countrySources).some(source=>source.url?.startsWith("https://tickerinside.com/"))?<a href="https://tickerinside.com/api/" target="_blank" rel="noreferrer" className="mt-2 inline-block text-primary underline">{tr("Allocation data: TickerInside · CC BY 4.0")}</a>:null}</RiskHelp>:null}
    </div>
    {view==="sectors"&&sectorLoading?<span role="status" className="sr-only">{tr("Updating sector data…")}</span>:null}
    <div role="group" aria-label={tr("Distribution view")} className="mt-5 flex flex-wrap gap-1">
      {VIEWS.map(item=><button key={item.key} type="button" aria-pressed={view===item.key} onClick={()=>{setView(item.key);setHover(null);}} className={cn("rounded-lg px-3 py-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",view===item.key?"bg-white/10 text-foreground":"text-muted-foreground hover:bg-white/5 hover:text-foreground")}>{tr(item.label)}</button>)}
    </div>
    {loadingPublic ? <div role="status" aria-label={tr("Loading allocation")} className="mt-4 grid min-h-[360px] place-items-center motion-safe:animate-pulse"><div className="size-52 rounded-full border-[34px] border-white/[0.05]"/></div> : rows.length===0 ? <p className="py-12 text-center text-sm text-muted-foreground">{tr("No Holdings")}</p> : <div className="mt-4 grid min-w-0 items-center gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)]">
      <div className="relative mx-auto w-full" onMouseLeave={()=>setHover(null)}>
        <svg ref={chartRef} viewBox={`${CHART_LEFT} ${CHART_TOP} ${CHART_WIDTH} ${CHART_HEIGHT}`} className="block h-auto w-full overflow-hidden" role="group" aria-label={tr("{0} distribution", {"0": tr(selected.label)})}>
          <text x="260" y="251" textAnchor="middle" fill="currentColor" fontSize="32" fontWeight="600">{incomeView?publicDistribution.incomeCount:data.assetCount}</text>
          <text x="260" y="280" textAnchor="middle" fill="var(--muted-foreground)" fontSize="17" fontWeight="500">{tr("Total Assets")}</text>
          {slices.map(({row,start})=>{
            const circumference=2*Math.PI*RING_RADIUS, length=row.share/100*circumference;
            return <g key={row.key}>
              {hover===row.key?<circle cx="260" cy="260" r={RING_RADIUS} fill="none" stroke={row.color} strokeWidth="90" strokeOpacity="0.22" strokeDasharray={`${svgCoordinate(length)} ${svgCoordinate(circumference-length)}`} transform={`rotate(${svgCoordinate(start * 180 / Math.PI)} 260 260)`}/>:null}
              <circle data-distribution-slice={row.key} cx="260" cy="260" r={RING_RADIUS} fill="none" stroke={row.color} strokeWidth="64" strokeDasharray={`${svgCoordinate(length)} ${svgCoordinate(circumference-length)}`} transform={`rotate(${svgCoordinate(start * 180 / Math.PI)} 260 260)`} tabIndex={0} role="img" aria-label={`${displayLabel(row)}: ${formatCurrency(row.valueUsd,currency)}, ${formatSharePercent(row.share)}`} onMouseEnter={()=>activate(row)} onClick={()=>activate(row)} onFocus={()=>activate(row)} onBlur={()=>setHover(null)} className="outline-none"/>
            </g>;
          })}
          {[...slices].sort((a, b) => b.row.share - a.row.share).map(({ row, middle }) => <DistributionLabel key={row.key} row={row} angle={middle} displayName={row.label==="Information Technology"?tr("Technology"):displayLabel(row)} />)}
        </svg>
        {active&&tooltipAnchor?<div role="tooltip" style={{left:`${(tooltipAnchor.x-CHART_LEFT)/CHART_WIDTH*100}%`,top:`${(tooltipAnchor.y-CHART_TOP)/CHART_HEIGHT*100}%`,transform:`translate(${tooltipAnchor.x>260?"-100%":"0"}, -100%)`}} className="pointer-events-none absolute z-10 w-max max-w-[calc(100vw-32px)] rounded-md border border-white/10 bg-[#292929] px-3 py-2.5 text-xs shadow-xl">
          <div className="flex items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{backgroundColor:active.color}}/><span title={tooltipName} className="min-w-0 truncate whitespace-nowrap">{tooltipName}</span></div>
            <div className="mt-1 pl-4 font-mono whitespace-nowrap">{formatCurrency(active.valueUsd,currency)} ({formatSharePercent(active.share)})</div>
        </div>:null}
      </div>
      <div className="min-w-0 overflow-x-auto rounded-lg [scrollbar-width:thin]">
        <table className="mobile-record-table distribution-record-table w-full min-w-[490px] text-left text-xs" aria-label={tr("{0} distribution table", {"0": tr(selected.label)})}>
          <thead className="text-[11px] font-normal text-muted-foreground"><tr className="border-b border-border"><th scope="col" className="py-3 pr-4 font-normal">{tr(selected.column)}</th><th scope="col" className="px-3 py-3 text-right font-normal whitespace-nowrap">{tr("Holding Value")}</th><th scope="col" className="px-3 py-3 text-right font-normal">{tr("Allocation")}</th>{view!=="sectors"&&!publicView?<th scope="col" className="py-3 pl-3 text-right font-normal whitespace-nowrap">{tr("Unrealized Gain")}</th>:null}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.key} onMouseEnter={()=>activate(row)} onMouseLeave={()=>setHover(null)} className={cn("border-b border-border/60 last:border-0",hover===row.key&&"bg-white/[0.035]")}>
            <th scope="row" className="py-3 pr-4 font-medium"><button type="button" onFocus={()=>activate(row)} onBlur={()=>setHover(null)} onClick={()=>activate(row)} className="flex items-center gap-2 whitespace-nowrap rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="size-2 shrink-0 rounded-full" style={{backgroundColor:row.color}}/><span className={cn(view==="assets"&&"max-w-[240px] whitespace-normal rounded-md bg-white/[0.07] px-2 py-1 text-left")}>{displayLabel(row)}</span></button></th>
            <td data-label={tr("Holding Value")} className="px-3 py-3 text-right font-mono whitespace-nowrap">{formatCurrency(row.valueUsd,currency)}</td>
            <td data-label={tr("Allocation")} className="px-3 py-3 text-right font-mono whitespace-nowrap text-muted-foreground">{formatSharePercent(row.share)}</td>
            {view!=="sectors"&&!publicView?<td data-label={tr("Unrealized Gain")} className={cn("py-3 pl-3 text-right font-mono whitespace-nowrap",row.unrealizedGainUsd===null||row.unrealizedGainUsd===0?"text-muted-foreground":row.unrealizedGainUsd>0?"text-primary":"text-destructive")}>{row.unrealizedGainUsd===null?"—":`${row.unrealizedGainUsd>0?"+":""}${formatCurrency(row.unrealizedGainUsd,currency)}`}</td>:null}
          </tr>)}</tbody>
        </table>
      </div>
    </div>}

  </section>;
}

function DistributionLabel({ row, angle, displayName }: { row: DistributionRow; angle: number; displayName: string }) {


  if (row.share < 3) return null;
  const percentage = point(angle, RING_RADIUS);
  const width=220,height=28;
  const anchor=point(angle,RING_RADIUS+53);
  const x=anchor.x-width/2,y=anchor.y-height/2;

  return (
    <g data-slice-label-pair="" pointerEvents="none" aria-hidden="true" visibility="hidden">
      {row.share >= 3 ? (
        <text data-slice-percentage="" x={percentage.x} y={percentage.y} dy="0.35em" textAnchor="middle" fill="white" fontSize="16" fontWeight="500">{Math.round(row.share)}%</text>
      ) : null}
      <foreignObject data-slice-label="" data-slice-angle={angle} data-slice-share={row.share} x={svgCoordinate(x)} y={svgCoordinate(y)} width={width} height={height}>
        <div className="flex h-full items-center justify-center whitespace-nowrap text-[13px] leading-tight font-semibold text-muted-foreground">
          <span className="min-w-0 whitespace-nowrap">
            <span className="mr-1.5 inline-block size-[7px] rounded-full align-[1px]" style={{ backgroundColor: row.color }} />
            {displayName}
          </span>
        </div>
      </foreignObject>
    </g>
  );
}
