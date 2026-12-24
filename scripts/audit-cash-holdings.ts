/** Read-only reconciliation against the fictional Docker portfolio. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parse} from "dotenv";
import {getPrismaClient} from "../src/lib/prisma";
import {runAsUser} from "../src/lib/user-db";
import {getMonthPositions} from "../src/modules/portfolio/application/get-month-positions";
import {getCashPanel} from "../src/modules/portfolio/application/get-cash-panel";
import {cashDecimal} from "../src/modules/portfolio/domain/cash-ledger";
async function main(){
 const env=parse(readFileSync('.env.docker'));const {validateDockerEnvironment}=await import('./docker-local.mjs');validateDockerEnvironment(env);Object.assign(process.env,env);
 const db=getPrismaClient()!;
 try{const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'}});
 await runAsUser(user.id,async()=>{
  const month=await getMonthPositions();assert.ok(month);
  const panel=await getCashPanel(month.referenceDay);assert.ok(panel.available);assert.ok(panel.holdingMovements?.some(row=>row.label==='Buy'));assert.ok(panel.holdingMovements?.some(row=>row.label==='Sell'));
  let cash=0;
  for(const balance of panel.balances){
   const history=panel.holdingMovements!.filter(row=>row.currency===balance.currency);
   assert.ok(cashDecimal(history[0].balance).eq(balance.amount));
   const sum=history.reduce((amount,row)=>amount.plus(row.amount),cashDecimal('0'));assert.ok(sum.eq(balance.amount));
   const rate=balance.currency==='BRL'?1:balance.currency==='USD'?month.usdRate??panel.ratesBrl?.USD:month.eurRate??panel.ratesBrl?.EUR;assert.ok(rate);cash+=sum.mul(rate).toNumber();
  }
  const securities=month.positions.reduce((sum,row)=>sum+row.totalBrl,0);
  assert.ok(Math.abs(securities+cash-month.totalBrl)<0.000001,'Cash must be counted exactly once in NAV');
  console.info(JSON.stringify({currencies:panel.balances.length,cashHistoryRows:panel.holdingMovements!.length,explicitCashRows:panel.rows.length,navReconciled:true}));
 });}finally{await db.$disconnect();}
}main().catch(error=>{console.error(error.message);process.exitCode=1;});
