/** Read-only opt-in check of current country coverage. Never writes financial records. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {getMonthPositions} from '../src/modules/portfolio/application/get-month-positions';
import {getPortfolioMonths} from '../src/modules/portfolio/application/get-portfolio-months';
import {holdingCountryMetadata,countryExposureAt,OTHER_COUNTRY,NO_COUNTRY} from '../src/modules/portfolio/domain/country-exposure';
import {buildPortfolioDistribution,type DistributionHolding} from '../src/modules/portfolio/domain/portfolio-distribution';
import {readSecurityExposures} from '../src/modules/quotes/infrastructure/security-exposures';
import {incomeMetadata,UNCLASSIFIED,NOT_APPLICABLE} from '../src/modules/portfolio/domain/fixed-income-exposure';
async function main(){
 const db=getPrismaClient();assert.ok(db,'Database unavailable');
 const users=await db.user.findMany({where:process.env.AUDIT_USER_EMAIL?{email:process.env.AUDIT_USER_EMAIL}:{},select:{id:true},take:2});
 assert.equal(users.length,1,'Set AUDIT_USER_EMAIL explicitly when more than one user exists');
 const report=await runAsUser(users[0].id,async()=>{
  const months=await getPortfolioMonths(),month=await getMonthPositions(months.at(-1)?.referenceDate);assert.ok(month);
  const holdings:DistributionHolding[]=[];let sourceFailures=0;
  const asOf=new Date().toISOString().slice(0,10);
  for(const p of month.positions){
   if(p.liquidated||p.totalBrl<=0)continue;
   const metadata={...holdingCountryMetadata(p),income:incomeMetadata(p)};
   let exposure=metadata.countryExposure;
   let incomeExposure;
   if(metadata.countrySecurity)try{const result=await readSecurityExposures(metadata.countrySecurity,!!metadata.income);exposure=countryExposureAt(result.countries,asOf)??undefined;incomeExposure=result.fixedIncome??undefined;}catch{sourceFailures++;}
   holdings.push({assetId:p.assetId,label:p.assetName,assetClass:'',productType:p.productType??'',currency:p.valueCurrency,valueUsd:p.totalBrl,unrealizedGainUsd:null,countryExposure:exposure,income:metadata.income,incomeExposure,maturityDate:p.maturityDate});
  }
  const expected=holdings.reduce((sum,row)=>sum+row.valueUsd,0);
  const outputs=[];
  for(const scale of [1,.2,.17]){
   const data=buildPortfolioDistribution(holdings.map(row=>({...row,valueUsd:row.valueUsd*scale}))),sum=data.countries.reduce((sum,row)=>sum+row.valueUsd,0);
   assert.ok(Math.abs(sum-expected*scale)<.00001);assert.ok(Math.abs(data.countries.reduce((sum,row)=>sum+row.share,0)-100)<1e-8);
   outputs.push(data.countries.map(row=>[row.label,row.share]));
  }
  const allocation=buildPortfolioDistribution(holdings,asOf),incomeTotal=holdings.filter(row=>row.income).reduce((sum,row)=>sum+row.valueUsd,0);
  for(const rows of [allocation.maturities,allocation.fixedIncomeSectors]){assert.ok(Math.abs(rows.reduce((sum,row)=>sum+row.valueUsd,0)-incomeTotal)<.00001);assert.ok(Math.abs(rows.reduce((sum,row)=>sum+row.share,0)-100)<1e-8);}
  const income={count:allocation.incomeCount,maturityUnclassifiedPercent:allocation.maturities.find(row=>row.label===UNCLASSIFIED)?.share??0,maturityNotApplicablePercent:allocation.maturities.find(row=>row.label===NOT_APPLICABLE)?.share??0,sectorUnclassifiedPercent:allocation.fixedIncomeSectors.find(row=>row.label===UNCLASSIFIED)?.share??0};
  const first=outputs[0];for(const output of outputs.slice(1))output.forEach((row,index)=>assert.ok(Math.abs(Number(row[1])-Number(first[index][1]))<1e-8));
  return {income,holdings:holdings.length,countryBuckets:first.length,otherPercent:first.find(row=>row[0]===OTHER_COUNTRY)?.[1]??0,notCountrySpecificPercent:first.find(row=>row[0]===NO_COUNTRY)?.[1]??0,sourceFailures,valuationReconciles:true};
 });
 console.log(JSON.stringify(report));await db.$disconnect();
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Country audit failed');process.exitCode=1;});
