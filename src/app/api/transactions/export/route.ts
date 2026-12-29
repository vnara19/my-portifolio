/** Read-only, user-scoped transaction history. No live market requests and no current-FX conversion. */
import {rejectWithoutSession} from '@/modules/auth/session';
import {exportTransactionFile,TransactionExportIdentityError} from '@/modules/portfolio/application/transaction-file-export';
import {getAppLocale} from '@/lib/i18n/server';
import {getCurrentPortfolio} from '@/lib/user-db';
import {transactionDownloadName,transactionExample} from '@/modules/portfolio/domain/transaction-file';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(request.headers.get('sec-fetch-site')==='cross-site')return Response.json({message:'Origin not allowed.'},{status:403});
 const denied=await rejectWithoutSession({bucket:'transaction-export',max:12});if(denied)return denied;
 try{
  const example=new URL(request.url).searchParams.get('example')==='1';
  const csv=example?transactionExample(await getAppLocale()):await exportTransactionFile({download:true});
  const filename=example?'portfolio-example.csv':transactionDownloadName((await getCurrentPortfolio()).name,new Date().toISOString().slice(0,10));
  return new Response(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="${filename}"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }catch(error){if(error instanceof TransactionExportIdentityError)return Response.json({message:error.message,symbol:error.symbol},{status:422,headers:{'cache-control':'private, no-store'}});return Response.json({message:'Could not export all transactions. Check historical exchange rates and try again.'},{status:503});}
}
