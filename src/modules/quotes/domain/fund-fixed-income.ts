import {z} from 'zod';
import {completeExposure,publishedMaturityBucket,UNCLASSIFIED,type FixedIncomeExposure} from '@/modules/portfolio/domain/fixed-income-exposure';
const number=z.number().finite().min(0).max(100);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
const us=z.object({ticker:z.string(),holdings_as_of:day,fixed_income:z.object({by_maturity:z.array(z.object({bucket:z.string(),pct:number})).optional()}).nullable().optional(),composition:z.array(z.object({kind:z.string(),pct:number.nullable()})).optional()});
const kinds:Record<string,string>={treasury_bills:'Government Bonds',treasury_notes_and_bonds:'Government Bonds',foreign_government_bonds:'Government Bonds',corporate_bonds:'Corporate Bonds',agency_debt:'Agency Bonds',agency_mortgage_pools:'Securitized Debt',other_mortgage_backed:'Securitized Debt',collateralized_debt:'Securitized Debt',asset_backed_securities:'Securitized Debt',municipal_bonds:'Municipal Bonds',money_market_funds:'Money Market',repurchase_agreements:'Cash & Derivatives',cash:'Cash & Derivatives',derivatives:'Cash & Derivatives',other:'Other'};
export function parseUsFixedIncome(payload:unknown,symbol:string,retrievedAt:string):FixedIncomeExposure|null{
 const result=us.safeParse(payload);if(!result.success||result.data.ticker!==symbol)return null;
 const source={label:`${symbol} · TickerInside`,url:`https://tickerinside.com/api/v1/fund/${symbol.toLowerCase()}.json`,asOf:result.data.holdings_as_of,retrievedAt,note:'Published whole-fund maturity and debt composition from issuer files or SEC filings. CC BY 4.0; TickerInside attribution.'};
 const maturity=completeExposure((result.data.fixed_income?.by_maturity??[]).map(r=>({label:publishedMaturityBucket(r.bucket),weight:r.pct})),source);
 const sectors=completeExposure((result.data.composition??[]).flatMap(r=>r.pct===null?[]:[{label:kinds[r.kind]??UNCLASSIFIED,weight:r.pct}]),source);
 return maturity||sectors?{maturity,sectors}:null;
}
function decode(value:string){return value.replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');}
function component(page:string,key:string):unknown{
 for(const match of page.matchAll(/<walrus-render-on-client\b([^>]+)>/g)){
  if(!match[1].includes(`componentkey="${key}"`))continue;
  const value=/componentprops="([^"]*)"/.exec(match[1])?.[1];if(value)try{return JSON.parse(decode(value));}catch{return null;}
 }
 return null;
}
const datum=z.object({value:z.unknown()});
const container=z.object({hasData:z.boolean(),dataPointsByNameMap:z.object({asOf:datum,fund:datum,type:datum})});
const exposures=z.object({containersByNameMap:z.object({maturity:container.optional(),sector:container.optional()})});
const header=z.object({containersByNameMap:z.object({fundName:z.object({dataPointsByNameMap:z.object({productIsin:z.object({value:z.string()})})})})});
const issuerSector=(label:string)=>{
 if(/^(Treasuries|Sovereign)$/.test(label))return 'Government Bonds';
 if(/^Local Government/.test(label))return 'Municipal Bonds';
 if(label==='Supranational')return 'Supranational Bonds';
 if(label==='Banking')return 'Bank Debt';
 if(/^Agency (Fixed|Adjustable) Rate|Mortgage Backed/.test(label))return 'Securitized Debt';
 if(/Agency|Government Sponsored|Owned No Guarantee|Government Guaranteed/.test(label))return 'Agency Bonds';
 if(/Collateralized|Covered/.test(label))return 'Covered Bonds';
 if(/Mortgage|CMBS|ABS|Auto Backed|Credit Card|Whole Business|Stranded Cost/.test(label))return 'Securitized Debt';
 if(/Cash|Derivative/.test(label))return 'Cash & Derivatives';
 if(label==='Other')return 'Other';
 const corporate=['Consumer Cyclical','Electric','Technology','Healthcare','Communications','Insurance','Consumer Non-Cyclical','Energy','Capital Goods','Reits','Transportation','Basic Industry','Brokerage/Asset Managers/Exchanges','Natural Gas','Finance Companies','Real Estate','Industrial Other','Utility Other','Financial Other'];
 return corporate.includes(label)?'Corporate Bonds':UNCLASSIFIED;
};
export function parseIsharesFixedIncome(page:string,isin:string,url:string,retrievedAt:string):FixedIncomeExposure|null{
 const identity=header.safeParse(component(page,'fundHeader'));
 if(!identity.success||identity.data.containersByNameMap.fundName.dataPointsByNameMap.productIsin.value!==isin)return null;
 const parsed=exposures.safeParse(component(page,'exposureBreakdowns'));if(!parsed.success)return null;
 const convert=(c:z.infer<typeof container>|undefined,maturity:boolean)=>{
  if(!c?.hasData)return null;const p=c.dataPointsByNameMap;
  const values=z.array(number).safeParse(p.fund.value),labels=z.array(z.string()).safeParse(p.type.value);
  if(!values.success||!labels.success||values.data.length!==labels.data.length)return null;
  const raw=z.number().int().safeParse(p.asOf.value);if(!raw.success)return null;const stamp=String(raw.data),asOf=`${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}`;if(!day.safeParse(asOf).success)return null;
  return completeExposure(values.data.map((weight,i)=>({label:maturity?publishedMaturityBucket(labels.data[i]):issuerSector(labels.data[i]),weight})),{label:`${isin} · iShares`,url,asOf,retrievedAt,note:'Official issuer fund breakdown, using fund weights rather than benchmark or active weights.'});
 };
 const maturity=convert(parsed.data.containersByNameMap.maturity,true),sectors=convert(parsed.data.containersByNameMap.sector,false);
 return maturity||sectors?{maturity,sectors}:null;
}
