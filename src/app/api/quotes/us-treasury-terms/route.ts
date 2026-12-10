import { withTreasuryIndexes } from '@/modules/quotes/infrastructure/us-treasury-indexes';
import { treasuryCusip } from '@/modules/quotes/infrastructure/bond-reference';
import { treasuryAccrued } from '@/modules/portfolio/domain/us-treasury-market';
import { rejectWithoutSession } from '@/modules/auth/session';
import { validBondIdentifier } from '@/modules/portfolio/domain/international-bond';
import { readTreasuryMarketTerms } from '@/modules/quotes/infrastructure/us-treasury-market';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const denied=await rejectWithoutSession({bucket:'us-treasury-terms',max:30});if(denied)return denied;
  const identifier=new URL(request.url).searchParams.get('identifier')?.trim().toUpperCase() ?? '';
  if(!validBondIdentifier(identifier))return Response.json({message:'Enter a valid Treasury ISIN or CUSIP.'},{status:400});
  try {const today=new Date().toISOString().slice(0,10); const raw=await readTreasuryMarketTerms(identifier); const terms=raw?await withTreasuryIndexes(raw,treasuryCusip(identifier)!,today,today):null; if(terms)treasuryAccrued({...terms,observations:[]},terms.maturityDate,today,'100'); return Response.json({terms},{headers:{'Cache-Control':'private, no-store'}});}
  catch {return Response.json({terms:null,message:'Official Treasury terms are unavailable.'},{status:503,headers:{'Cache-Control':'private, no-store'}});}
}
