import { rejectWithoutSession } from '@/modules/auth/session';
import { validBondIdentifier } from '@/modules/portfolio/domain/international-bond';
import { readTreasuryMarketTerms } from '@/modules/quotes/infrastructure/us-treasury-market';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const denied=await rejectWithoutSession({bucket:'us-treasury-terms',max:30});if(denied)return denied;
  const identifier=new URL(request.url).searchParams.get('identifier')?.trim().toUpperCase() ?? '';
  if(!validBondIdentifier(identifier))return Response.json({message:'Enter a valid Treasury ISIN or CUSIP.'},{status:400});
  try {return Response.json({terms:await readTreasuryMarketTerms(identifier)},{headers:{'Cache-Control':'private, no-store'}});}
  catch {return Response.json({terms:null,message:'Official Treasury terms are unavailable.'},{status:503,headers:{'Cache-Control':'private, no-store'}});}
}
