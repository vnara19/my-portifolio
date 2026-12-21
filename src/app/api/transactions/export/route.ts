/** Read-only, user-scoped transaction history. No live market requests and no current-FX conversion. */
import {getUserDb} from '@/lib/user-db';
import {rejectWithoutSession} from '@/modules/auth/session';
import {transactionsCsv} from '@/modules/portfolio/domain/transactions-csv';
import { getCashState, cashMovementLegs } from '@/modules/portfolio/application/cash';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(request.headers.get('sec-fetch-site')==='cross-site')return Response.json({message:'Origin not allowed.'},{status:403});
 const denied=await rejectWithoutSession({bucket:'transaction-export',max:12});if(denied)return denied;
 try{
  const db=await getUserDb();if(!db)throw new Error('Database unavailable');
  const [rows,rates,accounts]=await Promise.all([
   db.positionTransaction.findMany({orderBy:[{occurredOn:'asc'},{createdAt:'asc'},{id:'asc'}],select:{kind:true,occurredOn:true,quantity:true,unitPriceBrl:true,amountBrl:true,note:true,transferId:true,position:{select:{accountId:true,asset:{select:{name:true,ticker:true,quoteSymbol:true,baseCurrency:true,assetType:true}}}}}}),
   db.dailyQuote.findMany({where:{symbol:{in:['USD','EUR']}},orderBy:{quoteDate:'asc'},select:{symbol:true,quoteDate:true,valueBrl:true}}),
   db.account.findMany({select:{id:true,name:true}}),
  ]);
  const names=new Map(accounts.map(a=>[a.id,a.name]));
  const cash=await getCashState();
  const cashRows=(cash?.movements??[]).filter(row=>['DEPOSIT','WITHDRAWAL','EXCHANGE','TAX_FEE'].includes(row.kind)).flatMap(row=>cashMovementLegs(row,0).map(leg=>({date:leg.day,currency:leg.currency,amount:leg.amount,side:row.kind==='EXCHANGE'?leg.id.endsWith(':fee')?'Exchange Fee':leg.id.endsWith(':out')?'Exchange Out':'Exchange In':row.kind==='DEPOSIT'?'Deposit':row.kind==='TAX_FEE'?'Taxes and Fees':'Withdrawal'})));
  const csv=transactionsCsv(rows.map(row=>({...row,quantity:row.quantity.toString(),unitPriceBrl:row.unitPriceBrl?.toString()??null,amountBrl:row.amountBrl.toString(),asset:row.position.asset,account:names.get(row.position.accountId)??''})),rates.map(rate=>({day:rate.quoteDate.toISOString().slice(0,10),currency:rate.symbol,rate:rate.valueBrl.toString()})),cashRows);
  return new Response(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="portfolio-transactions-${new Date().toISOString().slice(0,10)}.csv"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 }catch{return Response.json({message:'Could not export all transactions. Check historical exchange rates and try again.'},{status:503});}
}
