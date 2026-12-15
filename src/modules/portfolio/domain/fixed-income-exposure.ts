import type {CountrySource} from './country-exposure';
export const UNCLASSIFIED='Not Classified';
export const NO_MATURITY='No Fixed Maturity';
export const NOT_APPLICABLE='Not Applicable';
export const MATURITY_BUCKETS=['Matured','Under 1 Year','1–3 Years','3–5 Years','5–7 Years','7–10 Years','10–20 Years','20+ Years',NO_MATURITY,'Cash & Derivatives','Other',UNCLASSIFIED,NOT_APPLICABLE] as const;
export type ExposureWeights={weights:{label:string;weight:number}[];sources:CountrySource[]};
export type FixedIncomeExposure={maturity:ExposureWeights|null;sectors:ExposureWeights|null};
export type IncomeMetadata={kind:'direct'|'deposit'|'fund'|'synthetic';family?:string;openEnded?:boolean};
export function singleExposure(label:string,source?:CountrySource):ExposureWeights{return {weights:[{label,weight:100}],sources:source?[source]:[]};}
/** Whole-fund published percentages. Missing disclosure is never scaled away. */
export function completeExposure(rows:{label:string;weight:number}[],source:CountrySource):ExposureWeights|null{
 if(!rows.length||rows.length>300||rows.some(r=>!r.label||!Number.isFinite(r.weight)||r.weight<0||r.weight>100))return null;
 const sum=rows.reduce((s,r)=>s+r.weight,0);if(sum<=0||sum>100.15)return null;
 const totals=new Map<string,number>();
 for(const row of rows)totals.set(row.label,(totals.get(row.label)??0)+row.weight*(sum>100?100/sum:1));
 if(sum<100-1e-8)totals.set(UNCLASSIFIED,(totals.get(UNCLASSIFIED)??0)+100-sum);
 return {weights:[...totals].filter(([,weight])=>weight>1e-10).map(([label,weight])=>({label,weight})),sources:[source]};
}
export function exposureAt(value:ExposureWeights|null|undefined,asOf:string){return value&&value.sources.every(s=>(s.asOf??s.retrievedAt?.slice(0,10)??asOf)<=asOf)?value:null;}
export function maturityBucket(maturity:string|null|undefined,asOf:string):string{
 if(!maturity||!Number.isFinite(Date.parse(maturity)))return UNCLASSIFIED;
 if(maturity<=asOf)return 'Matured';
 for(const [years,label] of [[1,'Under 1 Year'],[3,'1–3 Years'],[5,'3–5 Years'],[7,'5–7 Years'],[10,'7–10 Years'],[20,'10–20 Years']] as const){
  const end=new Date(`${asOf}T00:00:00Z`);end.setUTCFullYear(end.getUTCFullYear()+years);
  if(Date.parse(maturity)<end.getTime())return label;
 }
 return '20+ Years';
}
export function publishedMaturityBucket(value:string):string{
 const label=value.toLowerCase().replace(/–|—/g,'-');
 if(/cash|derivative/.test(label))return 'Cash & Derivatives';
 if(/other/.test(label))return 'Other';
 if(/perpetual|no fixed/.test(label))return NO_MATURITY;
 if(/under 1\b|less than 1\b|\b0\s*-\s*1\b/.test(label))return 'Under 1 Year';
 if(/20\+|over 20|over 30|20 to 30|20\s*-\s*30|30\+/.test(label))return '20+ Years';
 const match=/(\d+)\s*(?:to|-)\s*(\d+)/.exec(label);if(!match)return UNCLASSIFIED;
 const a=Number(match[1]),b=Number(match[2]);
 for(const [min,max,bucket] of [[1,3,'1–3 Years'],[3,5,'3–5 Years'],[5,7,'5–7 Years'],[7,10,'7–10 Years'],[10,20,'10–20 Years']] as const)if(a>=min&&b<=max&&a<b)return bucket;
 return UNCLASSIFIED;
}
const families:Record<string,string>={Sovereign:'Government Bonds',Corporate:'Corporate Bonds',Agency:'Agency Bonds',Municipal:'Municipal Bonds',Supranational:'Supranational Bonds',CD:'Bank Debt',Covered:'Covered Bonds',Securitized:'Securitized Debt',Other:'Other',Bank:'Bank Debt'};
export function incomeMetadata(p:{assetType:string;productType?:string;quoteSymbol:string|null;bondFamily?:string;savingsFund?:boolean;allocations:{subclass:string}[]}):IncomeMetadata|undefined{
 if(p.quoteSymbol==='CSH2.PA')return {kind:'synthetic'};
 if(p.assetType==='treasury')return {kind:'direct',family:'Sovereign'};
 if(p.assetType==='fixed-income')return {kind:'direct',family:'Bank'};
 if(p.assetType==='international-bond')return {kind:'direct',family:p.bondFamily};
 if(p.assetType==='savings')return p.savingsFund?{kind:'fund',family:'Money Market'}:{kind:'deposit',family:'Bank',openEnded:true};
 if(p.allocations.some(a=>a.subclass==='Bond ETF'))return {kind:'fund'};
 return undefined;
}
export function directIncomeExposure(meta:IncomeMetadata,maturity:string|null|undefined,asOf:string):FixedIncomeExposure{
 const source={label:'Recorded security terms',note:'Contractual maturity and recorded debt family; no fund composition inferred.'};
 if(meta.kind==='synthetic')return {maturity:singleExposure(NOT_APPLICABLE),sectors:singleExposure('Money Market')};
 if(meta.kind==='fund')return {maturity:null,sectors:meta.family==='Money Market'?singleExposure('Money Market'):null};
 return {maturity:singleExposure(meta.openEnded?NO_MATURITY:maturityBucket(maturity,asOf),source),sectors:singleExposure(families[meta.family??'']??UNCLASSIFIED,source)};
}
