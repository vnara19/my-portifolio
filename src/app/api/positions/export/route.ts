/** Private, read-only snapshot of all current and fully closed positions. */
import { getUserDb } from '@/lib/user-db';
import { rejectWithoutSession } from '@/modules/auth/session';
import { getReportingCurrency } from '@/modules/portfolio/application/reporting-preference';
import { getPortfolioMonths } from '@/modules/portfolio/application/get-portfolio-months';
import { getMonthPositions } from '@/modules/portfolio/application/get-month-positions';
import { getPortfolioLedger } from '@/modules/portfolio/application/get-portfolio-ledger';
import { getHoldingsAnalytics } from '@/modules/portfolio/application/get-holdings-analytics';
import { positionsCsv } from '@/modules/portfolio/domain/positions-csv';
export const dynamic='force-dynamic';
export const maxDuration=300;
export async function GET(request:Request){
 if(request.headers.get('sec-fetch-site')==='cross-site')return Response.json({message:'Origin not allowed.'},{status:403});
 const unauthorized=await rejectWithoutSession({bucket:'positions-export',max:12});if(unauthorized)return unauthorized;
 try {
  const [currency,months]=await Promise.all([getReportingCurrency(),getPortfolioMonths()]);
  const db=await getUserDb();
  if(!db)throw new Error('Database unavailable');
  const accounts=await db.account.findMany({select:{id:true,name:true}});
  const names=new Map(accounts.map(account=>[account.id,account.name]));
  const month=await getMonthPositions(months.at(-1)?.referenceDate);
  const asOf=month?.referenceDay??new Date().toISOString().slice(0,10);
  const ledger=month?await getPortfolioLedger(months):null;
  const holdings=month?await getHoldingsAnalytics(month,ledger,currency):null;
  if(months.length&&!month)return Response.json({message:'Could not read the positions. Please try again.'},{status:503});
  const firstPurchases=new Map<string,string>();
  for(const entry of ledger?.originals??[]){
   if(!['OPENING','CONTRIBUTION'].includes(entry.kind)||entry.occurredOn>asOf)continue;
   const key=`${entry.accountId}:${entry.assetId}`,previous=firstPurchases.get(key);
   if(!previous||entry.occurredOn<previous)firstPurchases.set(key,entry.occurredOn);
  }
  const csv=positionsCsv((holdings?.positions??[]).map(position=>({position,accountName:names.get(position.accountId),analytics:holdings?.data[position.id],firstPurchase:firstPurchases.get(`${position.accountId}:${position.assetId}`)})),asOf,currency);
  return new Response(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="portfolio-positions-${asOf}.csv"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }catch{
  return Response.json({message:'Could not export the positions. Please try again.'},{status:503});
 }
}
