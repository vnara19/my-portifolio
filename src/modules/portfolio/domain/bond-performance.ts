import { bondValue, type InternationalBond } from './international-bond';

/** A bond's daily value follows its saved valuation mode, including cost-only holdings. */
export function bondReportingUnitPrice(bond: InternationalBond, day: string, nativeFx: number | null, reportingFx: number | null): number | null {
  if (day < bond.settlementDate || nativeFx === null || reportingFx === null || !Number.isFinite(nativeFx) || !Number.isFinite(reportingFx) || nativeFx <= 0 || reportingFx <= 0) return null;
  if(bond.treasuryMarket && bond.maturityDate && day<bond.maturityDate){
    const quote=bond.treasuryMarket.observations.filter(p=>p.date<=day).sort((a,b)=>b.date.localeCompare(a.date))[0];
    if(!quote||Date.parse(day)-Date.parse(quote.date)>7*86400000)return null;
    const weekday=new Date(day).getUTCDay();
    if(quote.date!==day&&weekday!==0&&weekday!==6&&day>(quote.through??quote.date)&&day<new Date().toISOString().slice(0,10))return null;
  }
  try { return bondValue(bond, day, nativeFx).unitPriceBrl.toNumber() / reportingFx; }
  catch { return null; }
}
