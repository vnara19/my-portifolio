/** Explicitly fictional local example. Idempotent event IDs; existing portfolios and cash stay intact. */
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {parse} from 'dotenv';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser,getUserDb} from '../src/lib/user-db';
import {createPension,addPensionEvent,readPensions} from '../src/modules/portfolio/application/irish-pension';
import {pensionLedger} from '../src/modules/portfolio/domain/irish-pension';
import {readCashLedger} from '../src/modules/portfolio/application/cash';
async function main(){
 const env=parse(readFileSync('.env.docker'));const {validateDockerEnvironment}=await import('./docker-local.mjs');validateDockerEnvironment(env);Object.assign(process.env,env);
 const db=getPrismaClient()!;
 try{
 const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'}}),portfolio=await db.portfolio.findFirstOrThrow({where:{userId:user.id,name:'My Portfolio'}});
 assert.ok(await db.institution.findFirst({where:{userId:user.id,portfolioId:portfolio.id,normalizedName:'local-demo-v2'}}),'Only the fictional v2 portfolio is permitted.');
 const backup='backups/before-demo-pension-2026-12-28.dump';if(!existsSync(backup)){mkdirSync('backups',{recursive:true});const result=spawnSync('docker',['exec','my-portifolio-postgres','sh','-c','pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'],{maxBuffer:100*1024*1024});assert.equal(result.status,0,'Local backup failed.');writeFileSync(backup,result.stdout,{mode:0o600});}
 await runAsUser(user.id,async()=>{
 const scoped=(await getUserDb())!,before=(await readCashLedger(scoped)).legs.map(l=>[l.id,l.amount]);
 const requestId='bfe0b91e-0817-4eab-9029-4addd5f00000',plan=await createPension({portfolioId:portfolio.id,requestId,name:'Demo Irish Pension',provider:'Fictitious workplace provider',planType:'workplace-unconfirmed',day:'2026-01-05',balance:'0',age:35,earnings:'50000',retirementAge:65});
 await scoped.asset.updateMany({where:{id:plan.id,name:'Demo Irish Workplace Pension'},data:{name:'Demo Irish Pension'}});
 for(let month=1;month<=12;month++)await addPensionEvent({portfolioId:portfolio.id,assetId:plan.id,requestId:`bfe0b91e-0817-4eab-9029-4addd5f000${String(month).padStart(2,'0')}`,day:`2026-${String(month).padStart(2,'0')}-15`,kind:'contribution',employee:'208.33',avc:'50',employer:'250',note:'Fictitious monthly contribution; age 35 and annual gross earnings EUR 50,000.'});
 const state=await readPensions();await addPensionEvent({portfolioId:portfolio.id,assetId:plan.id,requestId:'bfe0b91e-0817-4eab-9029-4addd5f00100',day:'2026-12-15',kind:'contribution',employee:'0',avc:'1500',employer:'0',bonusNotIncluded:'2000',expectedProfileRevision:state.profile?.revision,note:'Fictitious EUR 2,000 bonus added to gross income; EUR 1,500 invested as AVC.'});
 await addPensionEvent({portfolioId:portfolio.id,assetId:plan.id,requestId:'bfe0b91e-0817-4eab-9029-4addd5f00200',day:'2026-12-28',kind:'valuation',balance:'8200',note:'Fictitious provider statement balance, not a quoted fund price.'});
 const result=await readPensions(),own=result.plans.find(p=>p.id===plan.id)!;assert.equal(pensionLedger(own.plan.events).at(-1)?.balance,'8200.00');assert.deepEqual((await readCashLedger(scoped)).legs.map(l=>[l.id,l.amount]),before,'Spendable cash must be unchanged.');console.log('PASS: fictional pension added, monetary balance EUR 8,200; annual base EUR 50,000 plus explicit EUR 2,000 bonus; cash unchanged.');
 },portfolio.id);
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
