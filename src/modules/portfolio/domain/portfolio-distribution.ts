import {assetClassColor} from './asset-class-colors';
import {directIncomeExposure,exposureAt,UNCLASSIFIED,MATURITY_BUCKETS,type IncomeMetadata,type FixedIncomeExposure} from "./fixed-income-exposure";
import {OTHER_COUNTRY,type CountryExposure,type CountrySecurity,type CountrySource} from "./country-exposure";
import type { SectorExposure, SectorSource } from "./sector-exposure";
export type DistributionHolding = { assetId:string; identity?:{symbol:string;name:string;assetType?:string|null;quoteSymbol?:string|null;productType?:string|null}; income?:IncomeMetadata; incomeExposure?:FixedIncomeExposure; label:string; maturityDate?:string|null; assetClass:string; productType:string; countryExposure?:CountryExposure; countrySecurity?:CountrySecurity; sectorExposure?:SectorExposure; sectorSymbol?:string; currency:string; valueUsd:number; unrealizedGainUsd:number|null };
export type DistributionRow = { key:string; identity?:{symbol:string;name:string;assetType?:string|null;quoteSymbol?:string|null;productType?:string|null}; income?:IncomeMetadata; incomeExposure?:FixedIncomeExposure; label:string; maturityDate?:string|null; sectorSymbol?:string; countryExposure?:CountryExposure; countrySecurity?:CountrySecurity; sectorExposure?:SectorExposure; valueUsd:number; share:number; unrealizedGainUsd:number|null; color:string };
export type PortfolioDistribution = { incomeCount:number; maturities:DistributionRow[];fixedIncomeSectors:DistributionRow[];incomeSources:CountrySource[];assetCount:number; assets:DistributionRow[]; classes:DistributionRow[]; products:DistributionRow[]; sectors:DistributionRow[]; countrySources:CountrySource[];countries:DistributionRow[];sectorSources:SectorSource[]; currencies:DistributionRow[] };
const COLORS = ["#4285ff","#49cbdc","#ff850d","#ad80f8","#ffc62f","#579de5","#ed6aa6","#42ba91"];

/** All views aggregate the same holdings in one reporting currency. Missing gains remain unknown. */
export function buildPortfolioDistribution(holdings:DistributionHolding[],asOf=new Date().toISOString().slice(0,10)):PortfolioDistribution {
  const active=holdings.filter(p=>Number.isFinite(p.valueUsd)&&p.valueUsd>0);
  const total=active.reduce((sum,p)=>sum+p.valueUsd,0);
  const group=(keyOf:(p:DistributionHolding)=>string,labelOf:(p:DistributionHolding)=>string)=>{
    const map=new Map<string,Omit<DistributionRow,"share"|"color">>();
    for(const p of active){
      const key=keyOf(p), previous=map.get(key);
      map.set(key,{key,label:labelOf(p),valueUsd:(previous?.valueUsd??0)+p.valueUsd,unrealizedGainUsd:previous?(previous.unrealizedGainUsd===null||p.unrealizedGainUsd===null?null:previous.unrealizedGainUsd+p.unrealizedGainUsd):p.unrealizedGainUsd});
    }
    return [...map.values()].sort((a,b)=>b.valueUsd-a.valueUsd||a.key.localeCompare(b.key)).map((row,index)=>({...row,share:total?row.valueUsd/total*100:0,color:COLORS[index%COLORS.length]}));
  };
  const sectorExposures=new Map(active.map(holding=>{
    const primary=holding.sectorExposure;
    if(primary?.weights.some(part=>part.sector!=="Sector Unavailable"))return [holding.assetId,primary] as const;
    const debt=exposureAt(holding.incomeExposure?.sectors,asOf)??(holding.income?directIncomeExposure(holding.income,holding.maturityDate,asOf).sectors:null);
    const resolved=debt?{weights:debt.weights.map(part=>({sector:part.label===UNCLASSIFIED?"Sector Unavailable":part.label,weight:part.weight})),sources:debt.sources}:primary;
    return [holding.assetId,resolved] as const;
  }));
  const sectorHoldings=active.flatMap(holding=>(sectorExposures.get(holding.assetId)?.weights??[{sector:"Sector Unavailable",weight:100}]).map(part=>({...holding,assetClass:part.sector,valueUsd:holding.valueUsd*part.weight/100,unrealizedGainUsd:null})));
  const sectors=buildSectorRows(sectorHoldings,total);
  const sectorSources=[...new Map([...sectorExposures.values()].flatMap(exposure=>exposure?.sources??[]).filter((source):source is SectorSource=>typeof source.url==="string").map(source=>[`${source.label}:${source.asOf??""}`,source])).values()];
  const countryHoldings=active.flatMap(holding=>(holding.countryExposure?.weights??[{country:OTHER_COUNTRY,weight:100}]).map(part=>({...holding,assetClass:part.country,valueUsd:holding.valueUsd*part.weight/100,unrealizedGainUsd:null})));
  const countries=buildSectorRows(countryHoldings,total);
  const countrySources=[...new Map(active.flatMap(holding=>holding.countryExposure?.sources??[]).map(source=>[`${source.label}:${source.asOf??""}`,source])).values()];
  const incomeHoldings=active.filter(row=>row.income),incomeTotal=incomeHoldings.reduce((sum,row)=>sum+row.valueUsd,0);
  const incomeSources:CountrySource[]=[];
  const incomeRows=(field:'maturity'|'sectors')=>buildSectorRows(incomeHoldings.flatMap(holding=>{
    const base=directIncomeExposure(holding.income!,holding.maturityDate,asOf);
    const projection=exposureAt(holding.incomeExposure?.[field],asOf)??base[field];
    incomeSources.push(...projection?.sources??[]);
    return (projection?.weights??[{label:UNCLASSIFIED,weight:100}]).map(part=>({...holding,assetClass:part.label,valueUsd:holding.valueUsd*part.weight/100,unrealizedGainUsd:null}));
  }),incomeTotal);
  const maturities=incomeRows('maturity').sort((a,b)=>{const index=(label:string)=>{const i=(MATURITY_BUCKETS as readonly string[]).indexOf(label);return i<0?999:i;};return index(a.label)-index(b.label);});
  const fixedIncomeSectors=incomeRows('sectors');
  return {incomeCount:new Set(incomeHoldings.map(row=>row.assetId)).size,maturities,fixedIncomeSectors,incomeSources:[...new Map(incomeSources.map(source=>[`${source.label}:${source.asOf??''}`,source])).values()],countries,countrySources,sectors,sectorSources,assetCount:new Set(active.map(p=>p.assetId)).size,assets:group(p=>p.assetId,p=>p.label).map(row=>({...row,identity:active.find(p=>p.assetId===row.key)?.identity,color:['Pension','Previdência'].includes(active.find(p=>p.assetId===row.key)?.assetClass??'')?assetClassColor('Pension')!:row.color,income:active.find(p=>p.assetId===row.key)?.income,incomeExposure:active.find(p=>p.assetId===row.key)?.incomeExposure,maturityDate:active.find(p=>p.assetId===row.key)?.maturityDate,countryExposure:active.find(p=>p.assetId===row.key)?.countryExposure,countrySecurity:active.find(p=>p.assetId===row.key)?.countrySecurity,sectorSymbol:active.find(p=>p.assetId===row.key)?.sectorSymbol,sectorExposure:active.find(p=>p.assetId===row.key)?.sectorExposure})),classes:group(p=>p.assetClass,p=>p.assetClass),products:group(p=>p.productType,p=>p.productType).map(row=>({...row,color:row.label==="Pension Plan"?row.color:assetClassColor(row.label)??row.color})),currencies:group(p=>p.currency,p=>p.currency)};
}

function buildSectorRows(holdings:DistributionHolding[],total:number):DistributionRow[] {
 const totals=new Map<string,number>();
 for(const holding of holdings)totals.set(holding.assetClass,(totals.get(holding.assetClass)??0)+holding.valueUsd);
 return [...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([label,valueUsd],index)=>({key:label,label,valueUsd,share:total?valueUsd/total*100:0,unrealizedGainUsd:null,color:COLORS[index%COLORS.length]}));
}
