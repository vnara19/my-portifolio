/** Add missing Treasury families only to the explicitly fictional local portfolio; never reset fixtures. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {parse} from 'dotenv';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {getUserDb,runAsUser} from '../src/lib/user-db';
import {addPosition} from '../src/modules/portfolio/application/month-editing';
import {internationalBondSchema} from '../src/modules/portfolio/domain/international-bond';
import {prepareTreasuryMarket,readTreasuryMarketTerms} from '../src/modules/quotes/infrastructure/us-treasury-market';
import {readUsTreasuryPrices} from '../src/modules/quotes/infrastructure/us-treasury-prices';
import {treasuryMarketValue,treasuryAccrued,treasuryCouponDates} from '../src/modules/portfolio/domain/us-treasury-market';
async function main(){
const env=parse(readFileSync('.env.docker'));const {validateDockerEnvironment}=await import('./docker-local.mjs');validateDockerEnvironment(env);Object.assign(process.env,env);
const db=getPrismaClient()!;
try{
 const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'}});
 const portfolio=await db.portfolio.findFirstOrThrow({where:{userId:user.id,name:'My Portfolio'}});
 assert.ok(await db.institution.findFirst({where:{userId:user.id,portfolioId:portfolio.id,normalizedName:'local-demo-v2'}}),'Only the fictional v2 portfolio is permitted.');
 const backup='backups/before-demo-treasuries-2026-12-28.dump';if(!existsSync(backup)){mkdirSync('backups',{recursive:true});const result=spawnSync('docker',['exec','my-portifolio-postgres','sh','-c','pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'],{maxBuffer:100*1024*1024});assert.equal(result.status,0,'Local backup failed.');writeFileSync(backup,result.stdout,{mode:0o600});}
 const today=new Date().toISOString().slice(0,10),prices=await readUsTreasuryPrices(today);
 await runAsUser(user.id,async()=>{
  const scoped=(await getUserDb())!,month=await scoped.portfolioMonth.findFirstOrThrow({where:{referenceDate:new Date(today.slice(0,7)+'-01')}}),account=await scoped.account.findFirstOrThrow({where:{institution:{normalizedName:'local-demo-v2'}}});
  for(const type of ['Note','Bond','TIPS','FRN','Bill']){
   const marker=`local-demo:us-treasury:${type}`;if(await scoped.asset.findFirst({where:{normalizedKey:marker}})){console.log(`${type}: already present`);continue;}
   let quote:typeof prices[number]|undefined,terms:Awaited<ReturnType<typeof readTreasuryMarketTerms>>=null;
   for(const candidate of prices.filter(p=>p.type===type&&p.maturityDate>='2027-06-01').slice(0,6)){terms=await readTreasuryMarketTerms(candidate.cusip);if(terms){quote=candidate;break;}}
   if(!quote||!terms){console.log(`${type}: official terms unavailable; not added`);continue;}
   let bond=internationalBondSchema.parse({type:'international-bond',identifier:quote.cusip,issuer:'U.S. Treasury',issuerCountry:'United States',family:'Sovereign',currency:'USD',structure:type==='Bill'?'Zero':type==='TIPS'?'Inflation':type==='FRN'?'Floating':'Fixed',faceAmount:'1000',faceValuePerBond:'1000',settlementDate:today,maturityDate:quote.maturityDate,totalPaid:'1000',accruedInterestPaid:'0',...['Note','Bond'].includes(type)?{fixedCoupon:{annualRate:terms.couponRate,frequency:2,anchorDate:treasuryCouponDates({...terms,observations:[]},quote.maturityDate).find(day=>day>today)??quote.maturityDate,dayCount:'Manual'}}:{},valuationMode:'Cost',quotes:[]});
   const ready=await prepareTreasuryMarket(bond,today),value=treasuryMarketValue(ready,today,'1000');
   bond={...bond,totalPaid:value.total.toDecimalPlaces(2).toFixed(2),accruedInterestPaid:treasuryAccrued(ready.treasuryMarket!,quote.maturityDate,today,'1000').toDecimalPlaces(2).toFixed(2)};
   const usd=await scoped.dailyQuote.findFirstOrThrow({where:{symbol:'USD',quoteDate:{lte:new Date(today)}},orderBy:{quoteDate:'desc'}}),eur=await scoped.dailyQuote.findFirstOrThrow({where:{symbol:'EUR',quoteDate:{lte:new Date(today)}},orderBy:{quoteDate:'desc'}});
   // Funding equals the fixture purchase exactly, preserving the existing cash balance.
   const funding=await scoped.cashMovement.create({data:{userId:user.id,kind:'DEPOSIT',occurredOn:new Date(today),currency:'USD',amount:bond.totalPaid,fxBrl:usd.valueBrl,usdRateBrl:usd.valueBrl,eurRateBrl:eur.valueBrl,note:`Fictitious funding for Demo US Treasury ${type}`,sourceKey:marker}});
   const prior=new Set((await scoped.asset.findMany({select:{id:true}})).map(a=>a.id));
   try{await addPosition({monthId:month.id,addition:{accountId:account.id,value:'1000',strategy:null,allocations:[],newAsset:{kind:'international-bond',name:`Demo US Treasury ${type}`,ticker:null,maturityDate:bond.maturityDate,quoteCheckToken:null,manualPriceBrl:null,bondContract:bond,treasuryMarketRequested:true}}});const created=(await scoped.asset.findMany({select:{id:true}})).find(a=>!prior.has(a.id));assert.ok(created);await scoped.asset.update({where:{id:created.id},data:{normalizedKey:marker}});console.log(`${type}: added ${quote.cusip}`);}catch(e){await scoped.cashMovement.delete({where:{id:funding.id}});throw e;}
  }
 },portfolio.id);
}finally{await db.$disconnect();}

}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
