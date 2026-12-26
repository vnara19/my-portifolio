/** Read-only, user-scoped transaction history. No live market requests and no current-FX conversion. */
import {rejectWithoutSession} from '@/modules/auth/session';
import {exportTransactionFile} from '@/modules/portfolio/application/transaction-file-export';
import {transactionExample,transactionDownloadCsv} from '@/modules/portfolio/domain/transaction-file';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(request.headers.get('sec-fetch-site')==='cross-site')return Response.json({message:'Origin not allowed.'},{status:403});
 const denied=await rejectWithoutSession({bucket:'transaction-export',max:12});if(denied)return denied;
 try{
  const example=new URL(request.url).searchParams.get('example')==='1';
  const csv=example?transactionExample():transactionDownloadCsv(await exportTransactionFile());
  return new Response(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="portfolio-${example?'example':new Date().toISOString().slice(0,10)}.csv"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }catch{return Response.json({message:'Could not export all transactions. Check historical exchange rates and try again.'},{status:503});}
}
