/** Exercise spreadsheet imports only in a disposable, loopback Docker schema. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {Client} from 'pg';
import {PrismaClient} from '../src/generated/prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';
import {getPrismaClient} from '../src/lib/prisma';
import {getUserDb,runAsUser} from '../src/lib/user-db';
import {checkTransactionImport as rawCheckImport,applyTransactionImport as rawApplyImport} from '../src/modules/portfolio/application/transaction-import';
import {transactionFileAssets} from '../src/modules/portfolio/application/transaction-file-symbols';
import {fillFileTradeCurrencies,matchingFileAssets} from '../src/modules/portfolio/domain/transaction-symbol';
import {exportTransactionFile as rawExportFile} from '../src/modules/portfolio/application/transaction-file-export';
import {csvRecords,transactionRows,transactionDownloadCsv,transactionFileCsv,type TransactionFileRow} from '../src/modules/portfolio/domain/transaction-file';
import type {TransactionImportRequest} from '../src/modules/portfolio/domain/transaction-import';
import {readCashLedger} from '../src/modules/portfolio/application/cash';
import {replayCash} from '../src/modules/portfolio/domain/cash-ledger';

const testListingReader=async(symbol:string)=>({exchange:symbol.endsWith('.DE')?'XETRA':symbol.endsWith('.SAO')?'B3':'NASDAQ',ticker:symbol.replace(/\.(DE|SAO)$/,''),providerSymbol:symbol});
const checkTransactionImport=(input:unknown)=>rawCheckImport(input,testListingReader);
const applyTransactionImport=(input:unknown,token:string)=>rawApplyImport(input,token,testListingReader);
const exportTransactionFile=(options:{download?:boolean}={})=>rawExportFile({...options,listingReader:testListingReader});
async function main(){
 const original=process.env.DATABASE_URL;assert.ok(original);
 const url=new URL(original);assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.port==='5433','Only Docker loopback is authorized.');
 const schema=`import_test_${Date.now()}`;assert.match(schema,/^import_test_\d+$/);
 const control=new PrismaClient({adapter:new PrismaPg({connectionString:original})});
 let local:ReturnType<typeof getPrismaClient>=null;
 const oldFetch=globalThis.fetch;let fxCalls=0;
 try{
  await control.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  const setup=new Client({connectionString:original,options:`-c search_path="${schema}"`});await setup.connect();
  try{for(const folder of (await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort()){const sql=await readFile(`prisma/migrations/${folder}/migration.sql`,'utf8');assert.ok(!/public\.|"public"|DROP SCHEMA/i.test(sql));await setup.query(sql);}}finally{await setup.end();}
  url.searchParams.set('schema',schema);process.env.DATABASE_URL=url.toString();process.env.BETTER_AUTH_SECRET='isolated-import-test-secret';
  local=getPrismaClient()!;
  globalThis.fetch=async input=>{fxCalls++;const address=new URL(String(input));assert.equal(address.hostname,'api.frankfurter.dev');const currency=address.pathname.includes('/EUR/')?'EUR':'USD';return Response.json({date:address.searchParams.get('date'),base:currency,quote:'BRL',rate:currency==='EUR'?6:5});};
  const user=await local.user.create({data:{name:'Import fixture',email:`import-${randomUUID()}@example.invalid`,enabledCurrencies:['USD','EUR','BRL']}});
  const other=await local.user.create({data:{name:'Isolation fixture',email:`other-${randomUUID()}@example.invalid`,enabledCurrencies:['USD','EUR','BRL']}});
  const reference=new Date();reference.setUTCDate(1);reference.setUTCHours(0,0,0,0);const on=reference.toISOString().slice(0,10);
  const stamp=()=>Date.now();
  await runAsUser(user.id,async()=>{
   const db=(await getUserDb())!;
   const month=await db.portfolioMonth.create({data:{userId:user.id,referenceDate:reference}});
   const institution=await db.institution.create({data:{userId:user.id,name:'Portfolio',normalizedName:'portfolio'}});
   const account=await db.account.create({data:{userId:user.id,institutionId:institution.id,name:'Main'}});
   await db.cashBook.create({data:{userId:user.id}});
   const stock=await db.asset.create({data:{userId:user.id,name:'Apple',ticker:'AAPL',quoteSymbol:'AAPL',normalizedKey:'fixture-stock',assetType:'us-stock',baseCurrency:'USD'}});
   await db.asset.create({data:{userId:user.id,name:'Bitcoin',ticker:'BTC',quoteSymbol:'BTC',normalizedKey:'fixture-crypto',assetType:'crypto',baseCurrency:'BTC'}});
   await db.asset.create({data:{userId:user.id,name:'European ETF',ticker:'FUND',quoteSymbol:'FUND.DE',normalizedKey:'fixture-fund',assetType:'eu-market',baseCurrency:'EUR'}});
   await db.asset.create({data:{userId:user.id,name:'Brazilian stock',ticker:'PETR4',quoteSymbol:'PETR4.SAO',normalizedKey:'fixture-br',assetType:'br-stock',baseCurrency:'BRL'}});
   const treasury=await db.asset.create({data:{userId:user.id,name:'Tesouro Prefixado',ticker:'TD:TESOURO-PREFIXADO:2031-01-01',quoteSymbol:'TD:TESOURO-PREFIXADO:2031-01-01',normalizedKey:'fixture-td',assetType:'treasury',baseCurrency:'BRL',maturityDate:new Date('2031-01-01')}});
   const foreign=await local!.asset.create({data:{userId:other.id,name:'Other user stock',normalizedKey:'foreign',quoteSymbol:'OTHER',baseCurrency:'USD',assetType:'us-stock'}});
   for(const [symbol,value] of [['USD',5],['EUR',6],['AAPL',1000],['BTC',500000],['FUND.DE',120],['PETR4.SAO',25],['TD:TESOURO-PREFIXADO:2031-01-01',2000]] as const){
    await db.manualQuote.create({data:{userId:user.id,referenceDate:reference,symbol,valueBrl:value,baseCurrency:symbol==='EUR'?'EUR':'USD',instrumentType:'FIXTURE'}});
    if(symbol==='USD'||symbol==='EUR')await db.dailyQuote.create({data:{symbol,baseCurrency:symbol,instrumentType:'FIAT',quoteDate:reference,valueBrl:value,provider:'isolated-test',fetchedAt:new Date()}});
   }
   for(const [currency,amount,fx] of [['USD',1000,5],['EUR',100,6],['BRL',1000,1]] as const)await db.cashMovement.create({data:{userId:user.id,kind:'DEPOSIT',occurredOn:reference,currency,amount,fxBrl:fx,usdRateBrl:5,eurRateBrl:6}});
   const state=async()=>createHash('sha256').update(JSON.stringify(await Promise.all([db.asset.findMany({orderBy:{id:'asc'}}),db.position.findMany({orderBy:{id:'asc'}}),db.positionTransaction.findMany({orderBy:{id:'asc'}}),db.cashMovement.findMany({orderBy:{id:'asc'}}),db.portfolioMonth.findMany({orderBy:{id:'asc'}})]))).digest('hex');
   const blank:TransactionFileRow={row:2,symbol:'',side:'Deposit',quantity:'',price:'',commission:'0',date:on,currency:'USD',amount:'',notes:'',toCurrency:'',toAmount:'',feeCurrency:'',scheduledDate:'',id:'',account:''};
   const rows:TransactionFileRow[]=[{...blank,row:2,symbol:'AAPL',side:'Buy',quantity:'2',price:'200',commission:'1',amount:'401',notes:'Imported note'}, {...blank,row:3,currency:'EUR',amount:'50',date:`${on} 09:00:00`}, {...blank,row:4,side:'Taxes and Fees',amount:'2'}, {...blank,row:5,side:'Conversion',amount:'10',toCurrency:'EUR',toAmount:'9',feeCurrency:'USD',commission:'1'}, {...blank,row:6,symbol:'AAPL',side:'Dividend',amount:'5',date:`${on} 14:30:00`}, {...blank,row:7,side:'Withdrawal',amount:'5'}];
   const plan:TransactionImportRequest={rows,replace:false,bindings:{},prepared:{}};
   let before=await state();const started=stamp();
   const checked=await checkTransactionImport(plan);assert.equal(await state(),before,'Check must roll back every write.');
   await assert.rejects(()=>applyTransactionImport({...plan,rows:[{...rows[0],amount:'999'}]},checked.token),/changed or expired/);
   assert.equal(await state(),before);
   await applyTransactionImport(plan,checked.token);
   const cash=replayCash((await readCashLedger(db)).legs).balances;
   assert.equal(cash.get('USD')?.toFixed(),'586');assert.equal(cash.get('EUR')?.toFixed(),'159');
   assert.equal((await db.position.findFirstOrThrow({where:{assetId:stock.id}})).quantity.toFixed(),'2');
   assert.match((await db.positionTransaction.findFirstOrThrow({where:{kind:'CONTRIBUTION'}})).note!,/Imported%20note/);
   console.log(`PASS: check rollback, signed confirmation, trades, notes, cash, taxes, conversions and dividends (${stamp()-started} ms).`);
   before=await state();
   await assert.rejects(()=>checkTransactionImport({...plan,rows:[{...blank,row:2,side:'Withdrawal',amount:'999999'}]}),/Insufficient/);assert.equal(await state(),before);
   await assert.rejects(()=>checkTransactionImport({...plan,rows:[{...rows[0],symbol:'FOREIGN'}],bindings:{FOREIGN:foreign.id}}),/owned asset/);assert.equal(await state(),before);
   console.log('PASS: insufficient cash and foreign ownership roll back the entire batch.');
   const couponDay=new Date(reference.getTime()+86400000).toISOString().slice(0,10);
   const bondDay=on,bondMaturity=`${reference.getUTCFullYear()+2}-${on.slice(5)}`;
   const fixedRow={...blank,row:2,symbol:'CDB FIXTURE',currency:'BRL' as const,side:'Buy' as const,quantity:'3',price:'100',amount:'300'};
   const fixedPlan:TransactionImportRequest={rows:[fixedRow],replace:false,bindings:{},prepared:{'2':{monthId:month.id,addition:{accountId:account.id,value:'300',strategy:null,allocations:[],newAsset:{name:'CDB fixture',kind:'fixed-income',ticker:null,maturityDate:bondMaturity,appliedOn:on,quoteCheckToken:null,manualPriceBrl:null,fixedIncomeContract:{product:'CDB',issuer:'Fixture',indexer:'PRE',rate:'10',basis:'BUSINESS_252',purchaseQuantity:'3'}}}}}};
   before=await state();const fixedCheck=await checkTransactionImport(fixedPlan);assert.equal(await state(),before);await applyTransactionImport(fixedPlan,fixedCheck.token);
   const bondRow={...blank,row:2,symbol:'US61768UU475',side:'Buy' as const,quantity:'0.2',price:'1000',amount:'200'};
   const bondPlan:TransactionImportRequest={rows:[bondRow,{...blank,row:3,symbol:bondRow.symbol,side:'Coupon',date:couponDay,amount:'5',scheduledDate:couponDay,notes:'Coupon note'}],replace:false,bindings:{},prepared:{'2':{monthId:month.id,addition:{accountId:account.id,value:'200',strategy:null,allocations:[],newAsset:{name:'Bond fixture',kind:'international-bond',ticker:null,maturityDate:bondMaturity,quoteCheckToken:null,manualPriceBrl:null,bondContract:{type:'international-bond',identifier:'US61768UU475',issuer:'Fixture Bond',issuerCountry:'United States',family:'Corporate',currency:'USD',structure:'Fixed',fixedCoupon:{annualRate:'4',frequency:12,anchorDate:couponDay,dayCount:'Manual'},faceAmount:'200',settlementDate:bondDay,maturityDate:bondMaturity,totalPaid:'200',accruedInterestPaid:'0',faceValuePerBond:'1000',valuationMode:'Cost',quotes:[]}}}}}};
   before=await state();const bondCheck=await checkTransactionImport(bondPlan);assert.equal(await state(),before);await applyTransactionImport(bondPlan,bondCheck.token);
   const extras:TransactionImportRequest={rows:[{...blank,row:2,side:'Buy',symbol:'BTC',quantity:'0.001',price:'100000',amount:'100'},{...blank,row:3,side:'Buy',symbol:'FUND',currency:'EUR',quantity:'2',price:'20',amount:'40'},{...blank,row:4,side:'Buy',symbol:'PETR4',currency:'BRL',quantity:'2',price:'25',amount:'50'},{...blank,row:5,side:'Buy',symbol:treasury.ticker!,currency:'BRL',quantity:'0.01',price:'2000',amount:'20'}],replace:false,bindings:{},prepared:{'5':{monthId:month.id,addition:{accountId:account.id,assetId:treasury.id,value:'0.01',strategy:null,allocations:[],purchase:{price:'1',amountInvested:'20',commission:'0',currency:'BRL',occurredOn:on,contractedRate:'10'}}}}};
   const beforeFxCalls=fxCalls;const extrasCheck=await checkTransactionImport(extras);assert.ok(fxCalls-beforeFxCalls<=2,"Dated FX is deduplicated within the batch.");await applyTransactionImport(extras,extrasCheck.token);
   const salePlan:TransactionImportRequest={rows:[{...blank,row:2,symbol:'AAPL',side:'Sell',date:couponDay,quantity:'1',price:'210',commission:'1',amount:'209'}],replace:false,bindings:{},prepared:{}};
   const saleCheck=await checkTransactionImport(salePlan);await applyTransactionImport(salePlan,saleCheck.token);
   assert.equal((await db.position.findFirstOrThrow({where:{assetId:stock.id}})).quantity.toFixed(),'1');
   console.log('PASS: completed CDB, international bond and coupon, crypto, EUR fund, BRL stock, Tesouro Direto and partial sale.');
   const past=new Date(reference);past.setUTCMonth(past.getUTCMonth()-1);const pastDay=past.toISOString().slice(0,10);
   const maturedRow={...blank,row:3,symbol:'MATURED BOND',side:'Buy' as const,date:pastDay,quantity:'0.1',price:'1000',amount:'100'};
   const matured:TransactionImportRequest={rows:[{...blank,row:2,date:pastDay,amount:'150'},maturedRow,{...blank,row:4,symbol:maturedRow.symbol,side:'Redemption',date:couponDay,amount:'100',scheduledDate:on}],replace:false,bindings:{},prepared:{'3':{monthId:month.id,addition:{accountId:account.id,value:'100',strategy:null,allocations:[],newAsset:{name:'Matured fixture',kind:'international-bond',ticker:null,maturityDate:on,quoteCheckToken:null,manualPriceBrl:null,bondContract:{type:'international-bond',identifier:'US61690D6W39',issuer:'Matured Fixture',issuerCountry:'United States',family:'Corporate',currency:'USD',structure:'Zero',faceAmount:'100',settlementDate:pastDay,maturityDate:on,totalPaid:'100',accruedInterestPaid:'0',faceValuePerBond:'1000',valuationMode:'Cost',quotes:[]}}}}}};
   before=await state();const maturedCheck=await checkTransactionImport(matured);assert.equal(await state(),before);await applyTransactionImport(matured,maturedCheck.token);
   assert.equal(await db.cashMovement.count({where:{kind:'REDEMPTION'}}),1);
   console.log('PASS: historical matured bond purchase and dated redemption.');
   const fixedAsset=await db.asset.findFirstOrThrow({where:{assetType:'fixed-income'}});
   const exits:TransactionImportRequest={rows:[{...blank,row:2,symbol:fixedAsset.name,side:'Sell',date:couponDay,currency:'BRL',amount:'50',notes:'Partial bank withdrawal'}, {...blank,row:3,symbol:treasury.ticker!,side:'Sell',date:couponDay,currency:'BRL',quantity:'0.01',price:'2200',amount:'22'}],replace:false,bindings:{},prepared:{}};
   const exitsCheck=await checkTransactionImport(exits);await applyTransactionImport(exits,exitsCheck.token);
   assert.equal((await db.position.findFirstOrThrow({where:{assetId:treasury.id,portfolioMonthId:month.id}})).quantity.toFixed(),'0');
   assert.match((await db.positionTransaction.findFirstOrThrow({where:{position:{assetId:fixedAsset.id},kind:'WITHDRAWAL'}})).note!,/Partial%20bank%20withdrawal/);
   console.log('PASS: amount-based bank withdrawal and early Tesouro Direto sale.');
   const thirdFeeRows=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv([{...blank,row:2,side:'Conversion',currency:'USD',amount:'1',toCurrency:'EUR',toAmount:'0.9',feeCurrency:'BRL',commission:'0.01',date:couponDay}]))));
   const thirdFee={rows:thirdFeeRows,replace:false,bindings:{},prepared:{}};
   const thirdFeeCheck=await checkTransactionImport(thirdFee);await applyTransactionImport(thirdFee,thirdFeeCheck.token);
   assert.equal((await db.cashMovement.findFirstOrThrow({where:{kind:'EXCHANGE',feeCurrency:'BRL'}})).fee.toFixed(),'0.01');
   const exported=transactionRows(csvRecords(await exportTransactionFile()));
   assert.ok(exported.every(row=>row.id));assert.ok(exported.some(row=>row.side==='Dividend'&&row.date.includes('14:30:00')));assert.ok(exported.some(row=>row.side==='Deposit'&&row.date.includes('09:00:00')));
   const same:TransactionImportRequest={rows:exported,replace:false,bindings:{},prepared:{}};
   before=await state();const sameCheck=await checkTransactionImport(same);assert.equal(sameCheck.imported,0);await applyTransactionImport(same,sameCheck.token);assert.equal(await state(),before);
   const replacement={...same,replace:true};const replaceCheck=await checkTransactionImport(replacement);assert.equal(await state(),before);await applyTransactionImport(replacement,replaceCheck.token);assert.equal(await state(),before,'Round trip must preserve exact records and positions.');
   console.log('PASS: complete CSV append deduplication and exact full-history replacement round trip.');
   const fileAssets=await transactionFileAssets(await db.asset.findMany(),testListingReader);
   const downloaded=await exportTransactionFile({download:true});
   assert.equal(csvRecords(downloaded)[0].length,7);assert.doesNotMatch(downloaded,/\[Portfolio:/);
   const previewRows=fillFileTradeCurrencies(transactionRows(csvRecords(downloaded)),fileAssets).map(row=>{
    if(row.currency)return row;
    const assets=matchingFileAssets(row.symbol,fileAssets);assert.equal(assets.length,1,'Missing receipt currencies are completed explicitly in preview.');
    return {...row,currency:(assets[0].assetType==='crypto'?'USD':assets[0].baseCurrency) as TransactionFileRow['currency']};
   });
   const compact={...replacement,rows:previewRows};
   assert.ok(compact.rows.every(row=>!row.id));
   const compactCheck=await checkTransactionImport(compact);assert.equal(await state(),before);assert.equal(compactCheck.imported,0);
   await applyTransactionImport(compact,compactCheck.token);assert.equal(await state(),before,'Compact download replacement must preserve owned records exactly.');
   await assert.rejects(()=>checkTransactionImport({...compact,rows:compact.rows.filter(row=>row.side!=='Dividend')}),/every exported row/);assert.equal(await state(),before);
   console.log('PASS: compact download without IDs restores all asset types exactly and rejects incomplete histories.');
   const incomplete={...replacement,rows:exported.filter(row=>row.side!=='Dividend')};await assert.rejects(()=>checkTransactionImport(incomplete),/every exported row/);assert.equal(await state(),before);
   const cashOnly={...replacement,rows:exported.filter(row=>row.id.startsWith('cash:'))};const cashCheck=await checkTransactionImport(cashOnly);assert.equal(await state(),before);await applyTransactionImport(cashOnly,cashCheck.token);assert.equal(await db.position.count(),0);assert.equal(await db.positionTransaction.count(),0);
   assert.equal(await local!.asset.count({where:{userId:other.id}}),1);
   console.log('PASS: removing whole assets, incomplete replacement rejection and other-user isolation.');
   const unlinked=compact.rows.map(row=>{
    const assets=matchingFileAssets(row.symbol,fileAssets);
    const original=exported.find(source=>source.side===row.side&&source.date===row.date&&assets.some(asset=>[asset.name,asset.quoteSymbol,asset.ticker].includes(source.symbol)));
    // Simulate completing the contract payment date in preview, outside Notes.
    return {...row,id:'',scheduledDate:original?.scheduledDate??''};
   });const treasuryRow=unlinked.find(row=>row.side==='Buy'&&matchingFileAssets(row.symbol,fileAssets).some(asset=>asset.id===treasury.id))!;
   const rebuild:TransactionImportRequest={rows:unlinked,replace:true,bindings:{},prepared:{[treasuryRow.row]:{monthId:month.id,addition:{accountId:account.id,assetId:treasury.id,value:treasuryRow.quantity,strategy:null,allocations:[],purchase:{price:'1',amountInvested:treasuryRow.amount,commission:'0',currency:'BRL',occurredOn:on,contractedRate:'10'}}}}};
   const rebuildCheck=await checkTransactionImport(rebuild);await applyTransactionImport(rebuild,rebuildCheck.token);
   assert.equal((await db.position.findFirstOrThrow({where:{assetId:stock.id,portfolioMonthId:month.id}})).quantity.toFixed(),'1');
   assert.equal(await db.cashMovement.count({where:{kind:'COUPON'}}),1);assert.equal(await db.cashMovement.count({where:{kind:'REDEMPTION'}}),1);
   assert.equal(await local!.asset.count({where:{userId:other.id}}),1);
   console.log('PASS: rebuilding all asset types from seven-column files, including third-currency conversion fees.');

  });
 }finally{
  globalThis.fetch=oldFetch;if(local)await local.$disconnect();
  await control.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.$disconnect();process.env.DATABASE_URL=original;
 }
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Import test failed.');process.exitCode=1;});
