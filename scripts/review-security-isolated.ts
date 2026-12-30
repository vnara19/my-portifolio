/** Run current ownership and built HTTP checks against a disposable Docker schema. */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {Client} from 'pg';
async function main(){
 const url=new URL(process.env.DATABASE_URL!);
 assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.port==='5433','Docker only.');
 const schema=`english099_${randomBytes(8).toString('hex')}`;
 const control=new Client({connectionString:url.toString()});await control.connect();
 try{
  await control.query(`CREATE SCHEMA "${schema}"`);
  const setup=new Client({connectionString:url.toString(),options:`-c search_path="${schema}"`});await setup.connect();
  try{for(const name of (await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort()){
   const sql=await readFile(`prisma/migrations/${name}/migration.sql`,'utf8');
   assert.ok(!/public\.|"public"|DROP SCHEMA|CONCURRENTLY/im.test(sql));await setup.query(sql);
  }}finally{await setup.end();}
  url.searchParams.set('schema',schema);
  const env={...process.env,DATABASE_URL:url.toString(),BETTER_AUTH_SECRET:randomBytes(48).toString('hex'),PORTFOLIO_TEST_DIST_DIR:'.next-validation'};
  for(const file of ['scripts/test-security-boundaries.ts','scripts/test-http-security.ts']){
   await new Promise<void>((resolve,reject)=>{
    const child=spawn(process.execPath,['--import','tsx',file],{env,stdio:'inherit'});
    child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error(`Security check failed: ${file}`)));
   });
  }
 }finally{await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Security review failed.');process.exitCode=1;});
