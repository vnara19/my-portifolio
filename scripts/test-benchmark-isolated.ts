/** Preference writes are confined to a disposable schema on verified development. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {Client} from 'pg';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {changeBenchmark} from '../src/modules/portfolio/application/benchmark-preference';
import {changeEnabledCurrencies} from '../src/modules/portfolio/application/currency-settings';
async function main(){
 const original=process.env.DATABASE_URL!;const direct=new URL(original);direct.hostname=direct.hostname.replace('-pooler.','.');
 assert.equal(direct.hostname,'ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech');
 const schema=`benchmark_test_${Date.now()}`,control=new Client({connectionString:direct.toString(),connectionTimeoutMillis:15000});await control.connect();
 try{
  await control.query(`CREATE SCHEMA "${schema}"`);
  const setup=new Client({connectionString:direct.toString(),options:`-c search_path="${schema}"`,connectionTimeoutMillis:15000});await setup.connect();
  try{const sql=[];for(const folder of (await readdir('prisma/migrations')).filter(f=>/^\d/.test(f)).sort()){const source=await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8');assert.ok(!/public\.|"public"|DROP SCHEMA|^BEGIN;|^COMMIT;|CONCURRENTLY/im.test(source));sql.push(`BEGIN;\n${source}\nCOMMIT;`);}await setup.query(sql.join('\n'));}finally{await setup.end();}
  const isolated=new URL(direct);isolated.searchParams.set('schema',schema);process.env.DATABASE_URL=isolated.toString();const db=getPrismaClient()!;
  const owner=await db.user.create({data:{name:'Benchmark test',email:`benchmark-${randomUUID()}@example.invalid`,enabledCurrencies:['USD'],reportingCurrency:'USD'}});
  const other=await db.user.create({data:{name:'Other test',email:`benchmark-${randomUUID()}@example.invalid`}});
  const saved=()=>db.user.findUniqueOrThrow({where:{id:owner.id}});
  assert.equal((await saved()).benchmark,'SP500');
  await runAsUser(owner.id,async()=>{
   await assert.rejects(changeBenchmark('CDI'),/BRL/);await assert.rejects(changeBenchmark('INVALID'));
   await changeEnabledCurrencies(['USD','BRL']);await changeBenchmark('CDI');
   assert.equal((await saved()).benchmark,'CDI');await assert.rejects(changeEnabledCurrencies(['USD']),/benchmark/);
   await changeBenchmark('USD');await changeEnabledCurrencies(['USD']);
   assert.equal((await saved()).benchmark,'USD');
   await changeEnabledCurrencies(['USD','BRL']);
   await Promise.allSettled([changeBenchmark('CDI'),changeEnabledCurrencies(['USD'])]);
   const state=await saved();assert.ok(state.benchmark!=='CDI'||state.enabledCurrencies.includes('BRL'));
  });
  assert.equal((await db.user.findUniqueOrThrow({where:{id:other.id}})).benchmark,'SP500');
  assert.equal(await db.positionTransaction.count(),0);assert.equal(await db.cashMovement.count(),0);
  console.log('PASS: defaults, ownership, CDI eligibility, currency lock and concurrent updates; no real portfolio writes.');
 }finally{await getPrismaClient()?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();process.env.DATABASE_URL=original;}
}
main().catch(error=>{console.error(error instanceof Error?error.message.replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'):'Benchmark verification failed.');process.exitCode=1;});
