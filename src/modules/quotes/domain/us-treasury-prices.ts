import {validBondIdentifier} from '@/modules/portfolio/domain/international-bond';
export const US_TREASURY_PRICE_SOURCE='https://www.treasurydirect.gov/GA-FI/FedInvest/todaySecurityPriceDetail';
export type UsTreasuryPrice={cusip:string;type:'Bill'|'Note'|'Bond'|'TIPS'|'FRN';couponRate:string;maturityDate:string;quoteDate:string;referenceBidPer100:string};
const text=(html:string)=>html.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
function day(value:string){
 const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);if(!match)return null;
 const result=`${match[3]}-${match[1]}-${match[2]}`;return validDay(result)?result:null;
}
function validDay(value:string){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
/** Treasury's published bid reference only. Auction prices, yields and missing/zero bids are never prices. */
export function parseUsTreasuryPrices(html:string,asOf:string):UsTreasuryPrice[]{
 if(!validDay(asOf))throw new Error('Invalid quote cutoff');
 const heading=/Prices For:\s*(?:([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})|(\d{4})\s+([A-Za-z]+)\s+(\d{1,2}))/i.exec(text(html));
 if(!heading)return [];
 const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].findIndex(m=>m.toLowerCase()===(heading[1]??heading[5]).slice(0,3).toLowerCase())+1;
 const quoteDate=`${heading[3]??heading[4]}-${String(month).padStart(2,'0')}-${(heading[2]??heading[6]).padStart(2,'0')}`;
 if(!validDay(quoteDate)||quoteDate>asOf||Date.parse(asOf)-Date.parse(quoteDate)>7*86400000)throw new Error('Treasury reference date is unavailable or stale');
 const rows=[...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>text(cell[1])));
 if(!rows.some(row=>row.join('|')==='CUSIP|SECURITY TYPE|RATE|MATURITY DATE|CALL DATE|BUY|SELL|END OF DAY'))throw new Error('Treasury price columns changed');
 const types:Record<string,UsTreasuryPrice['type']>={'MARKET BASED BILL':'Bill','MARKET BASED NOTE':'Note','MARKET BASED BOND':'Bond','TIPS':'TIPS','MARKET BASED FRN':'FRN'};
 const result:UsTreasuryPrice[]=[],seen=new Set<string>();
 for(const row of rows){
  if(row.length!==8||!/^912[A-Z0-9]{6}$/.test(row[0])||!validBondIdentifier(row[0]))continue;
  const maturityDate=day(row[3]),type=types[row[1]],rate=row[2].replace(/%$/,'');
  if(!type||!maturityDate||maturityDate<=asOf||!/^\d+(?:\.\d+)?$/.test(rate)||Number(rate)>100||!/^\d+(?:\.\d+)?$/.test(row[6])||Number(row[6])<=0||Number(row[6])>1000)continue;
  if(seen.has(row[0]))throw new Error('Duplicate Treasury reference');seen.add(row[0]);
  result.push({cusip:row[0],type,couponRate:rate,maturityDate,quoteDate,referenceBidPer100:row[6]});
 }
 return result;
}
