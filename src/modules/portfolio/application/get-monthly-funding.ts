import {getUserDb} from '@/lib/user-db';
import {getCashState} from './cash';
import {getCashFx} from './cash-valuation';
import {readIrishPension,pensionParts} from '../domain/irish-pension';
import {monthlyFunding,type FundingEntry} from '../domain/monthly-funding';
import type {CashCurrency} from '../domain/cash-ledger';
/** Funding is external capital, never sales, distributions, conversions, profits or opening balances. */
export async function getMonthlyFunding(asOf:string,currency:CashCurrency){
 const db=await getUserDb();if(!db)return [];
 const [cash,fx,first,assets]=await Promise.all([getCashState(),getCashFx(),db.portfolioMonth.findFirst({orderBy:{referenceDate:'asc'},select:{referenceDate:true}}),db.asset.findMany({where:{assetType:'pension'},select:{fixedIncomeContract:true}})]);
 const entries:FundingEntry[]=[];
 if(cash){for(const leg of cash.legs.filter(l=>l.external&&l.day<=asOf)){const rate=fx(leg.currency,currency,leg.day,leg),value=rate===null?null:Number(leg.amount)*rate;entries.push({day:leg.day,inflow:value===null?null:Math.max(value,0),outflow:value===null?null:Math.max(-value,0)});}}
 else{
  const rows=await db.positionTransaction.findMany({where:{kind:{in:['CONTRIBUTION','WITHDRAWAL']},transferId:null,position:{asset:{assetType:{not:'pension'}}},occurredOn:{lte:new Date(asOf)}},select:{id:true,kind:true,occurredOn:true,amountBrl:true}});
  for(const row of rows){const day=row.occurredOn.toISOString().slice(0,10),leg={id:row.id,day,currency:'BRL' as const,amount:row.amountBrl.toFixed(),external:true,order:0},rate=fx('BRL',currency,day,leg),value=rate===null?null:row.amountBrl.toNumber()*rate;entries.push({day,inflow:row.kind==='CONTRIBUTION'?value:0,outflow:row.kind==='WITHDRAWAL'?value:0});}
 }
 for(const asset of assets){const plan=readIrishPension(asset.fixedIncomeContract);if(!plan)continue;for(const event of plan.events.filter(e=>!e.deleted&&e.day<=asOf)){
  const amount=['contribution','prior-contribution'].includes(event.kind)?pensionParts(event).reduce((sum,p)=>sum+Number(p.amount),0):event.kind==='withdrawal'?-Number(event.amount??0):0;
  if(!amount)continue;const rate=currency==='EUR'?1:currency==='BRL'?Number(event.fx):Number(event.fx)/Number(event.usdFx),value=Number.isFinite(rate)&&rate>0?amount*rate:null;
  entries.push({day:event.day,inflow:value===null?null:Math.max(value,0),outflow:value===null?null:Math.max(-value,0)});
 }}
 const from=[first?.referenceDate.toISOString().slice(0,10),...entries.map(e=>e.day)].filter((v):v is string=>Boolean(v)).sort()[0]??asOf;
 return monthlyFunding(entries,from,asOf);
}
