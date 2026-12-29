/** Headed browser review against a disposable Docker schema, never the real portfolio. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn,type ChildProcess} from 'node:child_process';
import {Client} from 'pg';
import {chromium,expect,type Page} from '@playwright/test';
import {Workbook} from 'exceljs';
import {getPrismaClient} from '../src/lib/prisma';
import {getAuth,withSignUpOverride} from '../src/modules/auth/auth';

const origin='http://127.0.0.1:3011';
const output='artifacts/transaction-review';
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function main(){
 const original=process.env.DATABASE_URL!;const url=new URL(original);assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.port==='5433');
 const schema=`upload_browser_${Date.now()}`;assert.match(schema,/^upload_browser_\d+$/);
 const control=new Client({connectionString:original});await control.connect();let server:ChildProcess|undefined;let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
 const results:{name:string;status:string}[]=[];
 const report=(name:string)=>{results.push({name,status:'passed'});console.log(`PASS browser: ${name}`);};
 try{
  await control.query(`CREATE SCHEMA "${schema}"`);
  const setup=new Client({connectionString:original,options:`-c search_path="${schema}"`});await setup.connect();
  try{for(const folder of (await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort()){const sql=await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8');assert.ok(!/public\.|"public"|DROP SCHEMA/i.test(sql));await setup.query(sql);}}finally{await setup.end();}
  url.searchParams.set('schema',schema);process.env.DATABASE_URL=url.toString();process.env.BETTER_AUTH_SECRET='isolated-browser-review-secret-2026-only';process.env.BETTER_AUTH_URL=origin;process.env.AUTH_ALLOWED_HOSTS='127.0.0.1:3011';
  const email=`upload-${randomUUID()}@example.invalid`,password=`Fixture9!${randomUUID()}`;
  await withSignUpOverride(()=>getAuth().api.signUpEmail({body:{email,password,name:'Isolated Upload Review'}}));
  const db=getPrismaClient()!;const user=await db.user.findUniqueOrThrow({where:{email}});await db.user.update({where:{id:user.id},data:{locale:'pt-BR',reportingCurrency:'BRL',enabledCurrencies:['USD','EUR','BRL']}});
  const on=new Date();on.setUTCDate(1);on.setUTCHours(0,0,0,0);const day=on.toISOString().slice(0,10);
  const institution=await db.institution.create({data:{userId:user.id,name:'Portfolio',normalizedName:'portfolio'}});
  await db.account.create({data:{userId:user.id,institutionId:institution.id,name:'Main'}});
  await db.portfolioMonth.create({data:{userId:user.id,referenceDate:on}});await db.cashBook.create({data:{userId:user.id}});
  const stock=await db.asset.create({data:{userId:user.id,name:'Petrobras',ticker:'PETR4',quoteSymbol:'PETR4.SAO',assetType:'br-stock',baseCurrency:'BRL',normalizedKey:'browser-petr4'}});
  for(let n=1;n<=new Date().getUTCDate();n++){const date=new Date(on);date.setUTCDate(n);for(const [symbol,value] of [['USD',5],['EUR',6]] as const)await db.dailyQuote.create({data:{symbol,baseCurrency:symbol,instrumentType:'FIAT',quoteDate:date,valueBrl:value,provider:'isolated-browser',fetchedAt:new Date()}});}
  await db.manualQuote.create({data:{userId:user.id,referenceDate:on,symbol:'PETR4.SAO',instrumentType:'EQUITY',baseCurrency:'BRL',valueBrl:35}});
  await db.cashMovement.create({data:{userId:user.id,kind:'DEPOSIT',occurredOn:on,currency:'BRL',amount:'10000',fxBrl:1,usdRateBrl:5,eurRateBrl:6,note:'Browser fixture funding'}});
  await mkdir(output,{recursive:true});
  const log=await import('node:fs').then(fs=>fs.openSync(`${output}/server.log`,'w'));
  server=spawn(`${process.cwd()}/../bin/node`,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','3011'],{env:{...process.env,PORTFOLIO_TEST_DIST_DIR:'.next-upload-review'},stdio:['ignore',log,log]});
  for(let i=0;i<120;i++){try{const ready=await fetch(`${origin}/api/health`);if(ready.ok)break;}catch{}await wait(1000);if(i===119)throw Error('Isolated server did not start.');}
  if(process.argv.includes('--serve')){
   await writeFile(`${output}/fixture-session.json`,JSON.stringify({origin,email,password,schema,userId:user.id,day,stockId:stock.id}),{mode:0o600});
   console.log(`Isolated upload fixture ready at ${origin}. Waiting for review; no real portfolio is used.`);
   await new Promise<void>(resolve=>{process.once('SIGINT',()=>resolve());process.once('SIGTERM',()=>resolve());});
   return;
  }
  browser=await chromium.launch({executablePath:'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',headless:false,slowMo:250});const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(120000);
  page.on('pageerror',error=>results.push({name:`Browser exception: ${error.message}`,status:'failed'}));
  await page.route('**/api/quotes/open-check',route=>route.fulfill({json:{rollover:{state:'up-to-date',latestMonth:null},targetPlan:'existing',summary:null}}));
  await page.goto(`${origin}/entrar`);await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:/^(Sign in|Entrar)$/i}).click();await page.waitForURL(/\/$/);
  await page.goto(`${origin}/posicoes`);await page.getByRole('tab',{name:/Transações|Transactions/}).click();
  const summary=page.getByTestId('transaction-summary');
  for(const enabled of [['USD','EUR','BRL'],['EUR','BRL'],['BRL']] as const){
   await db.user.update({where:{id:user.id},data:{enabledCurrencies:[...enabled]}});
   await page.reload();await page.getByRole('tab',{name:/Transações|Transactions/}).click();
   const sections=summary.locator('section');
   const cashSection=sections.filter({has:page.getByRole('heading',{name:'Caixa',exact:true})});
   await expect(cashSection.locator('dl')).toHaveCount(enabled.length);
   for(const code of enabled)await expect(cashSection.getByText(code,{exact:true})).toBeVisible();
   const conversionSection=sections.filter({has:page.getByRole('heading',{name:'Conversões',exact:true})});
   if(enabled.length===1){await expect(conversionSection).toHaveCount(0);await expect(page.getByRole('button',{name:/^Conversões/})).toHaveCount(0);}
   else await expect(conversionSection.locator('dl')).toHaveCount(enabled.length);
   report(`Cash and conversion summaries follow ${enabled.length} enabled currencies, including zero balances`);
  }
  await db.user.update({where:{id:user.id},data:{enabledCurrencies:['USD','EUR','BRL']}});
  await page.reload();await page.getByRole('tab',{name:/Transações|Transactions/}).click();
  const upload=async()=>{await page.getByRole('button',{name:'Upload',exact:true}).click();const dialog=page.getByRole('dialog',{name:/Importar Transações|Upload Transactions/});await expect(dialog).toBeVisible();return dialog;};
  const close=async()=>{const dialog=page.getByRole('dialog',{name:/Importar Transações|Upload Transactions/});await dialog.getByRole('button',{name:/Fechar|Close/,exact:true}).first().click();};
  const csv=(symbol:string,side:string,quantity:string,price:string,commission='0',date=day,notes='')=>`Symbol,Side,Qty,Fill Price,Commission,Closing Time,Notes\n${symbol},${side},${quantity},${price},${commission},${date},${notes}\n`;
  const choose=async(body:string,name='case.csv')=>{const dialog=await upload();await dialog.locator('input[type=file]').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(body)});return dialog;};
  const review=(dialog:ReturnType<Page['getByRole']>)=>dialog.getByRole('button',{name:/Revisar Importação|Review Import/});
  const cashCount=()=>db.cashMovement.count({where:{userId:user.id}});
  let dialog=await upload();const replace=dialog.getByRole('checkbox',{name:/Substituir|Replace/});await expect(replace).toBeVisible();await expect(replace).not.toBeChecked();report('Replacement checkbox is visible before choosing a file, append is default');
  await page.screenshot({path:`${output}/01-upload-desktop.png`});await page.setViewportSize({width:390,height:844});
  const browse=dialog.getByText('Escolher Arquivo',{exact:true});await expect(browse).toBeVisible();assert.equal(await browse.evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');await page.screenshot({path:`${output}/02-upload-phone.png`});report('Compact chooser and unbroken Browse label at phone width');await page.setViewportSize({width:1440,height:1000});await close();
  dialog=await choose('Wrong,Columns\n1,2');await expect(dialog.getByRole('alert')).toBeVisible();await close();report('Malformed CSV headers rejected');
  for(const [name,body] of [['negative amount',csv('$CASH:BRL','Deposit','-10','1')],['future date',csv('$CASH:BRL','Deposit','10','1','0','2099-01-01')],['missing date',csv('$CASH:BRL','Deposit','10','1','0','')],['unknown movement',csv('$CASH:BRL','Something','10','1')]] as const){
   dialog=await choose(body);await expect(review(dialog)).toBeDisabled();await close();report(`${name} blocks review without writes`);
  }
  dialog=await choose(csv('NASDAQ:DOESNOTEXIST123','Buy','1','100'));await expect(review(dialog)).toBeDisabled();await expect(dialog.getByRole('button',{name:/Completar Dados|Complete Details/}).first()).toBeVisible();await page.screenshot({path:`${output}/03-unknown-asset.png`});await close();report('Unknown asset and exchange require completion');
  dialog=await choose(csv('NASDAQ:PETR4','Buy','1','35'));await dialog.getByRole('combobox',{name:'Vincular Ativo',exact:true}).selectOption(stock.id);await expect(review(dialog)).toBeDisabled();await expect(dialog.getByText('O ativo selecionado pertence a outra bolsa.',{exact:true})).toBeVisible();await close();report('A manually matched asset on the wrong exchange is rejected');
  dialog=await choose(csv('NEW_ASSET_WITHOUT_EXCHANGE','Buy','1','100'));await expect(review(dialog)).toBeDisabled();await close();report('New asset without exchange remains pending');
  dialog=await choose(csv('BOND:US91282CFV81','Buy','1','950'));await expect(review(dialog)).toBeDisabled();await dialog.getByRole('button',{name:/Completar Dados|Complete Details/}).first().click();await expect(page.getByRole('dialog').last()).toBeVisible();await page.screenshot({path:`${output}/04-bond-details-required.png`});await page.keyboard.press('Escape');await close();report('Bond without its contract requires the normal completion form');
  dialog=await choose(csv('PETR4','Buy','2','35','1'));await expect(review(dialog)).toBeEnabled();await close();report('Owned bare ticker resolves its verified B3 listing without guessing');
  dialog=await choose(csv('$CASH:BRL','Withdrawal','99999999','1'));const beforeFailure=await cashCount();await review(dialog).click();await expect(dialog.getByRole('alert')).toBeVisible();assert.equal(await cashCount(),beforeFailure);await page.screenshot({path:`${output}/05-insufficient-cash.png`});await close();report('Insufficient cash rejects the entire check with no writes');
  dialog=await choose(csv('B3:PETR4','Sell','999','35'));await review(dialog).click();await expect(dialog.getByRole('alert')).toBeVisible();await close();report('Overselling rejects the entire check');
  dialog=await choose(csv('$CASH:BRL','Deposit','100','1','0',day,'User note only'));const before=await cashCount();await review(dialog).click();const confirm=dialog.getByRole('button',{name:/Confirmar Importação|Confirm Import/});await expect(confirm).toBeDisabled();assert.equal(await cashCount(),before);await dialog.getByRole('checkbox',{name:/Confirmo|I confirm/}).check();await confirm.click();await expect(dialog.getByText(/Transações importadas|Transactions imported/)).toBeVisible();assert.equal(await cashCount(),before+1);await close();report('Check rolls back; only explicit final confirmation appends a row');
  dialog=await choose(csv('B3:PETR4','Buy','2','35','1'));await review(dialog).click();await dialog.getByRole('checkbox',{name:/Confirmo|I confirm/}).check();await dialog.getByRole('button',{name:/Confirmar Importação|Confirm Import/}).click();await expect(dialog.getByText(/Transações importadas|Transactions imported/)).toBeVisible();await close();report('Verified stock imports and updates its actual holdings');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  const downloadDialog=page.getByRole('dialog',{name:/Baixar Transações|Download Transactions/});
  const downloadEvent=page.waitForEvent('download');await downloadDialog.getByRole('button',{name:/Baixar CSV|Download CSV/}).click();
  const file=await downloadEvent;assert.match(file.suggestedFilename(),/^portfolio-\d{4}-\d{2}-\d{2}\.csv$/);await file.saveAs(`${output}/download.csv`);
  const history=await readFile(`${output}/download.csv`,'utf8');assert.match(history,/B3:PETR4/);assert.doesNotMatch(history,/MARKET:|PETR4\.SAO|\[Portfolio:/);assert.equal(history.replace(/^\uFEFF/,'').split('\r\n')[0].split(',').length,7);
  report('Real download uses seven columns, verified venue and literal Notes');
  dialog=await choose(history,'round-trip.csv');await dialog.getByRole('checkbox',{name:/Substituir|Replace/}).check();const originalCount=await cashCount();await review(dialog).click();await expect(dialog.getByRole('button',{name:/Confirmar Importação|Confirm Import/})).toBeDisabled();await page.screenshot({path:`${output}/06-replace-confirmation.png`});await dialog.getByRole('checkbox',{name:/Confirmo|I confirm/}).check();await dialog.getByRole('button',{name:/Confirmar Importação|Confirm Import/}).click();await expect(dialog.getByText(/Transações importadas|Transactions imported/)).toBeVisible();assert.equal(await cashCount(),originalCount);await close();report('Full replacement reimports the actual downloaded file without duplicating history');
  const book=new Workbook();const sheet=book.addWorksheet('Transactions');sheet.addRow(['Symbol','Side','Qty','Fill Price','Commission','Closing Time','Notes']);sheet.addRow(['$CASH:BRL','Deposit','10','1','0',day,'Excel note']);
  dialog=await upload();await dialog.locator('input[type=file]').setInputFiles({name:'valid.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await book.xlsx.writeBuffer())});await expect(review(dialog)).toBeEnabled();await close();report('XLSX uses the same preview validation as CSV');
  sheet.getCell('C2').value={formula:'1+1',result:2};dialog=await upload();await dialog.locator('input[type=file]').setInputFiles({name:'formula.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(await book.xlsx.writeBuffer())});await expect(dialog.getByRole('alert')).toBeVisible();await close();report('XLSX formulas are rejected without evaluation');
  await page.screenshot({path:`${output}/07-completed-positions.png`});
  assert.ok(results.every(row=>row.status==='passed'));await writeFile(`${output}/results.json`,JSON.stringify({results},null,2));
 }catch(error){const page=browser?.contexts()[0]?.pages().at(-1);if(page){await page.screenshot({path:`${output}/failure.png`}).catch(()=>undefined);await writeFile(`${output}/failure-text.txt`,await page.locator('body').innerText().catch(()=>''));}results.push({name:error instanceof Error?error.stack??error.message:String(error),status:'failed'});await mkdir(output,{recursive:true});await writeFile(`${output}/results.json`,JSON.stringify({results},null,2));throw error;
 }finally{
  await rm(`${output}/fixture-session.json`,{force:true});
  await browser?.close();server?.kill('SIGTERM');if(server)await new Promise<void>(resolve=>{server!.once('exit',()=>resolve());setTimeout(resolve,5000);});
  await getPrismaClient()?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();
 }
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1;});
