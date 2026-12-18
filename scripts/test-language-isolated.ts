/** Verify account language against a disposable schema; never mutate portfolio records. */
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";
import { getPrismaClient } from "../src/lib/prisma";
import { getAuth } from "../src/modules/auth/auth";
async function main() {
 const original=process.env.DATABASE_URL!;
 const direct=new URL(original);direct.hostname=direct.hostname.replace('-pooler.','.');
 assert.equal(direct.hostname,'ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech');
 const schema=`language_test_${Date.now()}`;
 const control=new Client({connectionString:direct.toString(),connectionTimeoutMillis:15000});await control.connect();
 try {
  await control.query(`CREATE SCHEMA "${schema}"`);
  const setup=new Client({connectionString:direct.toString(),options:`-c search_path="${schema}"`,connectionTimeoutMillis:15000});await setup.connect();
  try {const batches=[];for(const folder of (await readdir('prisma/migrations')).filter(name=>/^\d/.test(name)).sort()){
   const sql=await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8');assert.ok(!/public\.|"public"|DROP SCHEMA|^BEGIN;|^COMMIT;|CONCURRENTLY/im.test(sql));batches.push(`BEGIN;\n${sql}\nCOMMIT;`);
  }await setup.query(batches.join('\n'));}finally{await setup.end();}
  const isolated=new URL(direct);isolated.searchParams.set('schema',schema);process.env.DATABASE_URL=isolated.toString();process.env.BETTER_AUTH_URL='http://localhost:3000';process.env.AUTH_ALLOWED_HOSTS='localhost:3000';
  const db=getPrismaClient()!,auth=getAuth(),origin='http://localhost:3000',password=`Language!9${randomUUID()}`;
  const call=(path:string,body?:unknown,cookie='')=>auth.handler(new Request(`${origin}/api/auth${path}`,{method:body?'POST':'GET',headers:{origin,'x-forwarded-for':'127.0.0.1','content-type':'application/json',cookie},...(body?{body:JSON.stringify(body)}:{})}));
  const preferences={name:'Language test',password,reportingCurrency:'USD',enabledCurrencies:['USD'],riskFreeRate:2};
  const email=`language-${randomUUID()}@example.invalid`;
  assert.notEqual((await call('/sign-up/email',{...preferences,email,locale:'es'})).status,200);
  const signup=await call('/sign-up/email',{...preferences,email,locale:'pt-BR'});assert.equal(signup.status,200);const id=(await signup.json()).user.id;
  assert.equal((await db.user.findUniqueOrThrow({where:{id}})).locale,'pt-BR');
  const login=await call('/sign-in/email',{email,password});assert.equal(login.status,200);const cookie=login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
  assert.equal((await (await call('/get-session',undefined,cookie)).json()).user.locale,'pt-BR');
  assert.ok(login.headers.getSetCookie().some(value=>/max-age=7776000/i.test(value)), 'Persistent browser cookie must last 90 days.');
  const active=await db.session.findFirstOrThrow({where:{userId:id}});
  assert.ok(active.expiresAt.getTime()-Date.now()>89*86400000);
  await db.session.update({where:{id:active.id},data:{expiresAt:new Date(Date.now()+60*86400000)}});
  const beforeRead=await db.session.findUniqueOrThrow({where:{id:active.id}});
  const serverRead=await auth.api.getSession({headers:new Headers({cookie}),query:{disableRefresh:true}});assert.equal(serverRead?.user.id,id);
  assert.equal((await db.session.findUniqueOrThrow({where:{id:active.id}})).expiresAt.getTime(),beforeRead.expiresAt.getTime(),'Server rendering must not renew only the database expiry.');
  const renewed=await call('/get-session',undefined,cookie);assert.equal(renewed.status,200);
  assert.ok(renewed.headers.getSetCookie().some(value=>/max-age=7776000/i.test(value)));
  assert.ok((await db.session.findUniqueOrThrow({where:{id:active.id}})).expiresAt.getTime()-Date.now()>89*86400000);

  assert.equal((await call('/update-user',{locale:'en'},cookie)).status,403);
  await assert.rejects(()=>db.user.update({where:{id},data:{locale:'es'}}));
  await db.user.update({where:{id},data:{locale:'en'}});
  assert.equal((await (await call('/get-session',undefined,cookie)).json()).user.locale,'en');
  const english=await call('/sign-up/email',{...preferences,email:`default-${randomUUID()}@example.invalid`});assert.equal(english.status,200);assert.equal((await english.json()).user.locale,'en');
  assert.equal(await db.positionTransaction.count(),0);assert.equal(await db.cashMovement.count(),0);
  assert.equal((await call('/sign-out',{},cookie)).status,200);
  assert.equal(await (await call('/get-session',undefined,cookie)).json(),null);
  console.log('PASS: persistent 90-day cookie, rolling renewal, manual sign-out revocation; Portuguese signup, English default, invalid language rejection, session refresh, protected preference update and zero financial writes.');
 }finally{await getPrismaClient()?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();process.env.DATABASE_URL=original;}
}
main().catch(error=>{console.error(error instanceof Error?error.message.replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'):'Language verification failed.');process.exitCode=1;});
