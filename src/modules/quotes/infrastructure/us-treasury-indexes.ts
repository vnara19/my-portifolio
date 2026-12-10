import { Prisma } from '@/generated/prisma/browser';
import { z } from 'zod';
import { fetchJson } from './http';
import { bondDay } from '@/modules/portfolio/domain/international-bond';
import type { TreasuryMarket } from '@/modules/portfolio/domain/us-treasury-market';

const decimal = z.string().regex(/^\d+(?:\.\d+)?$/);
const cache = new Map<string, { until: number; promise: Promise<NonNullable<TreasuryMarket['indexes']>> }>();
/** Exact official effective dates only. Publication dates are not valuation dates. */
export function parseTreasuryIndexes(value: unknown, cusip: string, type: 'TIPS' | 'FRN') {
  const data = z.object({ data: z.array(z.record(z.string(), z.string().nullable())) }).parse(value).data;
  const seen = new Map<string, NonNullable<TreasuryMarket['indexes']>[number]>();
  for (const row of data) {
    if (row.cusip !== cusip) throw new Error('Treasury index identifier mismatch.');
    const date = bondDay.parse(type === 'TIPS' ? row.index_date : row.end_of_accrual_period);
    const point = type === 'TIPS'
      ? { date, indexRatio: decimal.refine(v => Number(v) > 0).parse(row.index_ratio) }
      : { date, accruedPer100: decimal.parse(row.int_pymt_period_accrued_int ?? row.accr_int_per100_pmt_period) };
    if (type === 'FRN' && row.accr_int_per_amt !== '100' && row.accr_int_per100_pmt_period === undefined) throw new Error('Unknown Treasury interest denomination.');
    const prior = seen.get(date);
    if (prior && JSON.stringify(prior) !== JSON.stringify(point)) throw new Error('Conflicting Treasury indexes.');
    seen.set(date, point);
  }
  return [...seen.values()].sort((a,b) => a.date.localeCompare(b.date));
}
export function readTreasuryIndexes(cusip: string, type: 'TIPS' | 'FRN', from: string, through: string, baseCpi?: string) {
  if (!/^912[A-Z0-9]{6}$/.test(cusip) || !bondDay.safeParse(from).success || !bondDay.safeParse(through).success || from > through) throw new Error('Invalid Treasury index request.');
  const key = `${cusip}:${type}:${from}:${through}:${baseCpi??""}`, prior = cache.get(key);
  if (prior && prior.until > Date.now()) return prior.promise;
  const promise = (async () => {
    const field = type === 'TIPS' ? 'index_date' : 'end_of_accrual_period';
    const endpoint = type === 'TIPS' ? 'tips_cpi_data_detail_v2' : 'frn_daily_indexes_v2';
    const points = new Map<string, NonNullable<TreasuryMarket['indexes']>[number]>();
    for (const table of [endpoint, endpoint.replace('_v2','')]) {
    for (let page = 1; page <= 4; page++) {
      const url = new URL(`https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/${table}`);
      url.searchParams.set('filter', `cusip:eq:${cusip},${field}:gte:${from},${field}:lte:${through}`);
      url.searchParams.set('sort', field); url.searchParams.set('page[size]', '10000'); url.searchParams.set('page[number]', String(page));
      const payload = await fetchJson(url, undefined, {timeoutMs: 15000});
      const parsed = parseTreasuryIndexes(payload, cusip, type);
      for(const point of parsed) if(!points.has(point.date)) points.set(point.date,point);
      const total = Number((payload as {meta?:{'total-pages'?:number}}).meta?.['total-pages'] ?? 1);
      if (page >= total) break;
      if (page === 4) throw new Error('Treasury index history exceeds the supported range.');
    }
    if(points.size >= (Date.parse(through)-Date.parse(from))/86400000+1) break;
    }
    if(type==='TIPS' && baseCpi && decimal.safeParse(baseCpi).success && Number(baseCpi)>0) {
      const missing:string[]=[];
      for(let value=Date.parse(from);value<=Date.parse(through);value+=86400000){const date=new Date(value).toISOString().slice(0,10);if(!points.has(date))missing.push(date);}
      if(missing.length){
        const cpi=await readReferenceCpi(missing[0],missing.at(-1)!);
        for(const date of missing){const reference=cpi.get(date);if(reference)points.set(date,{date,indexRatio:treasuryIndexRatio(reference,baseCpi)});}
      }
    }
    return parseTreasuryIndexPoints([...points.values()].sort((a,b)=>a.date.localeCompare(b.date)));
  })();
  if (cache.size > 100) cache.clear(); cache.set(key, {until: Date.now() + 15*60000, promise});
  promise.catch(() => cache.delete(key)); return promise;
}
function parseTreasuryIndexPoints(points: NonNullable<TreasuryMarket['indexes']>) {
  if (new Set(points.map(p => p.date)).size !== points.length) throw new Error('Duplicate Treasury index dates.');
  return points;
}
export async function withTreasuryIndexes<T extends Omit<TreasuryMarket, 'observations'>>(terms: T, cusip: string, from: string, through: string): Promise<T> {
  if (terms.securityType !== 'TIPS' && terms.securityType !== 'FRN') return terms;
  const points = await readTreasuryIndexes(cusip, terms.securityType, from, through, terms.inflationBaseCpi);
  const merged = new Map([...(terms.indexes ?? []), ...points].map(p => [p.date, p]));
  return {...terms, indexes: [...merged.values()].sort((a,b) => a.date.localeCompare(b.date))};
}

/** Treasury publishes reference CPI to five decimals and index ratios to five decimals. */
export function treasuryIndexRatio(reference: string, base: string) {
  decimal.parse(reference);decimal.refine(v=>Number(v)>0).parse(base);
  return new Prisma.Decimal(reference).div(base).toDecimalPlaces(5).toFixed(5);
}
const cpiCache=new Map<string,{until:number;promise:Promise<Map<string,string>>}>();
function readReferenceCpi(from:string,through:string){
  const key=`${from}:${through}`,prior=cpiCache.get(key);if(prior&&prior.until>Date.now())return prior.promise;
  const promise=(async()=>{
    const result=new Map<string,string>();
    for(let page=1;page<=4;page++){
      const url=new URL('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/tips_cpi_data_detail_v2');
      url.searchParams.set('filter',`index_date:gte:${from},index_date:lte:${through}`);
      url.searchParams.set('fields','index_date,ref_cpi');url.searchParams.set('sort','index_date');url.searchParams.set('page[size]','10000');url.searchParams.set('page[number]',String(page));
      const payload=await fetchJson(url,undefined,{timeoutMs:15000});
      const rows=z.object({data:z.array(z.object({index_date:bondDay,ref_cpi:decimal}))}).parse(payload).data;
      for(const row of rows){const prior=result.get(row.index_date);if(prior&&prior!==row.ref_cpi)throw new Error('Conflicting official reference CPI.');result.set(row.index_date,row.ref_cpi);}
      if(page>=Number((payload as {meta?:{'total-pages'?:number}}).meta?.['total-pages']??1))return result;
    }
    throw new Error('Reference CPI range is too large.');
  })();
  if(cpiCache.size>100)cpiCache.clear();cpiCache.set(key,{until:Date.now()+15*60000,promise});promise.catch(()=>cpiCache.delete(key));return promise;
}
