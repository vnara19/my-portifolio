import { fetchReferenceFxHistory } from "@/modules/quotes/infrastructure/frankfurter";
import { getUserDb } from "@/lib/user-db";
import type { Sp500Benchmark } from "@/modules/quotes/application/sp500-benchmark";
import { benchmarkInReference } from "../domain/benchmark-reporting";
import type { ReportingCurrency } from "../domain/reporting-preference";

// Only public date ranges and currencies enter this shared cache, never portfolio data.
const fxCache=new Map<string,{expires:number;promise:ReturnType<typeof fetchReferenceFxHistory>}>();
function publicFx(currency:"USD"|"EUR",from:string,to:string){
  const key=`${currency}:${from}:${to}`,hit=fxCache.get(key);if(hit&&hit.expires>Date.now())return hit.promise;
  const promise=fetchReferenceFxHistory(currency,from,to).catch(error=>{fxCache.delete(key);throw error;});
  if(fxCache.size>=24)fxCache.delete(fxCache.keys().next().value!);
  fxCache.set(key,{expires:Date.now()+3600_000,promise});return promise;
}
/** Convert benchmark levels with dated FX before calculating any return or statistic. */
export async function getOverviewBenchmark(benchmark:Sp500Benchmark,from?:string,through?:string,currency:ReportingCurrency="EUR"):Promise<Sp500Benchmark>{
  const native=benchmark.currency??"USD";
  const unavailable={...benchmark,points:[],source:`${benchmark.source} · ${currency} reference unavailable`,available:false};
  if(!benchmark.available||!from||!through)return unavailable;
  const baseline=benchmark.points.filter(p=>p.day<=from).at(-1);if(!baseline)return unavailable;
  const points=benchmark.points.filter(p=>p.day>=baseline.day&&p.day<=through);
  if(native===currency)return {...benchmark,points:benchmark.points.filter(p=>p.day<=through),source:`${benchmark.source} · ${currency}`,available:points.length>0,currency};
  const db=await getUserDb();if(!db)return unavailable;
  const required=[...new Set([native,currency].filter(code=>code!=="BRL"))] as ("USD"|"EUR")[];
  const start=new Date(Date.parse(baseline.day)-7*86400000).toISOString().slice(0,10);
  const rows=await db.dailyQuote.findMany({where:{symbol:{in:required},quoteDate:{gte:new Date(start),lte:new Date(through)}},orderBy:{quoteDate:"asc"},select:{symbol:true,quoteDate:true,valueBrl:true,provider:true}});
  const rates=(code:string)=>rows.filter(r=>r.symbol===code).map(r=>({day:r.quoteDate.toISOString().slice(0,10),rate:r.valueBrl.toNumber(),provider:r.provider}));
  const usd=rates("USD"),eur=rates("EUR");
  let converted=benchmarkInReference(points,currency,usd,eur,native);
  if(!converted){
    try{
      const loaded=await Promise.all(required.map(code=>publicFx(code,start,through)));
      // Preserve complete stored observations; fill incomplete crosses with a coherent ECB pair.
      const completeDays=new Set(required.length===1?(required[0]==="USD"?usd:eur).map(p=>p.day):usd.filter(u=>eur.some(e=>e.day===u.day&&e.provider===u.provider)).map(p=>p.day));
      required.forEach((code,index)=>{const target=code==="USD"?usd:eur;for(const point of loaded[index])if(!completeDays.has(point.day))target.push({day:point.day,rate:point.value,provider:"frankfurter-ecb"});target.sort((a,b)=>a.day.localeCompare(b.day));});
      converted=benchmarkInReference(points,currency,usd,eur,native);
    }catch{return unavailable;}
  }
  return converted?.length?{...benchmark,points:converted,source:`${benchmark.source} · ${currency} reference with historical FX`,available:true,currency}:unavailable;
}
