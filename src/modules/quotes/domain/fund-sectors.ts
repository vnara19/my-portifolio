import { z } from "zod";
import type { SectorExposure } from "@/modules/portfolio/domain/sector-exposure";
const fraction=z.object({raw:z.number().finite().min(0).max(1)});
const schema=z.object({quoteSummary:z.object({result:z.array(z.object({topHoldings:z.object({sectorWeightings:z.array(z.record(z.string(),fraction)),stockPosition:fraction,cashPosition:fraction.optional(),bondPosition:fraction.optional(),otherPosition:fraction.optional(),preferredPosition:fraction.optional(),convertiblePosition:fraction.optional()})})).min(1)})});
const names:Record<string,string>={realestate:"Real Estate",consumer_cyclical:"Consumer Discretionary",basic_materials:"Materials",consumer_defensive:"Consumer Staples",technology:"Information Technology",communication_services:"Communication Services",financial_services:"Financials",utilities:"Utilities",industrials:"Industrials",energy:"Energy",healthcare:"Health Care"};
/** Yahoo reports equity-sector weights separately from the fund's asset mix. */
export function parseFundSectors(payload:unknown,symbol:string,retrievedAt:string):SectorExposure|null {
 const parsed=schema.safeParse(payload);if(!parsed.success)return null;
 const top=parsed.data.quoteSummary.result[0].topHoldings;
 if(top.stockPosition.raw<=0)return null;
 const entries=top.sectorWeightings.flatMap(row=>Object.entries(row));
 if(new Set(entries.map(([key])=>key)).size!==entries.length||entries.some(([key])=>!names[key]))return null;
 const sum=entries.reduce((s,[,v])=>s+v.raw,0);
 if(sum<0.98||sum>1.02)return null;
 const equity=top.stockPosition.raw*100;
 const weights=entries.filter(([,v])=>v.raw>0).map(([key,v])=>({sector:names[key],weight:v.raw/sum*equity}));
 const cash=(top.cashPosition?.raw??0)*100,bonds=(top.bondPosition?.raw??0)*100;
 if(cash>0)weights.push({sector:"Cash & Savings",weight:cash});
 if(bonds>0)weights.push({sector:"Bonds",weight:bonds});
 // Preserve explicit provider categories; a missing allocation is a different case.
 for(const [sector,position] of [["Other Exposures",top.otherPosition],["Preferred Shares",top.preferredPosition],["Convertible Securities",top.convertiblePosition]] as const){
  if(position&&position.raw>0)weights.push({sector,weight:position.raw*100});
 }
 const known=weights.reduce((s,w)=>s+w.weight,0);
 if(known>100.1)return null;
 if(known<100-1e-8)weights.push({sector:"Sector Unavailable",weight:100-known});
 else if(known!==100)for(const weight of weights)weight.weight=weight.weight/known*100;
 return {weights,sources:[{label:`${symbol} · Yahoo Finance fund composition`,url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/holdings/`,retrievedAt,note:"Provider-reported fund sectors, mapped to common sector labels. Retrieval date is not the holdings publication date, which the provider does not supply. Equity weights are applied only to the equity portion; cash, bonds, provider-reported other exposures and missing classifications remain separate."}]};
}

/** Only a validated company profile may classify a stock; listing country is irrelevant. */
export function parseCompanySector(payload:unknown,symbol:string,retrievedAt:string):SectorExposure|null{
 const result=z.object({quoteSummary:z.object({result:z.array(z.object({assetProfile:z.object({sector:z.string()}),quoteType:z.object({symbol:z.string(),quoteType:z.literal('EQUITY')})})).min(1)})}).safeParse(payload);
 if(!result.success)return null;
 const row=result.data.quoteSummary.result[0];if(row.quoteType.symbol!==symbol)return null;
 const aliases:Record<string,string>={'Technology':'Information Technology','Consumer Cyclical':'Consumer Discretionary','Consumer Defensive':'Consumer Staples','Basic Materials':'Materials','Healthcare':'Health Care','Financial Services':'Financials'};
 const sector=aliases[row.assetProfile.sector]??row.assetProfile.sector;
 if(!['Energy','Materials','Industrials','Consumer Discretionary','Consumer Staples','Health Care','Financials','Information Technology','Communication Services','Utilities','Real Estate'].includes(sector))return null;
 return {weights:[{sector,weight:100}],sources:[{label:`${symbol} · Yahoo Finance company profile`,url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/profile/`,retrievedAt,note:'Provider company sector mapped to GICS labels; not inferred from listing venue.'}]};
}
