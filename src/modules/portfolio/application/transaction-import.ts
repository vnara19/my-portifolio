import {importPensionFileRows,readPensions} from './irish-pension';
import {addStockSplit} from './position-transactions';
import {currentPortfolioId} from "@/lib/user-db";
import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {Prisma} from '@/generated/prisma/client';
import {getUserDb,currentUserId,inUserTransaction,SCOPED_USER} from '@/lib/user-db';
import {MONTH_ROLLOVER_LOCK_KEY} from '@/lib/advisory-locks';
import {getEditingCatalog} from './get-editing-catalog';
import {readMonthQuoteValues} from '@/modules/quotes/application/month-quote-values';
import {exportTransactionFile} from './transaction-file-export';
import type {ListingIdentityReader} from '@/modules/quotes/application/listing-identity';
import {matchingFileAssets,transactionSymbolKey,fileListingIssue} from '../domain/transaction-symbol';
import {transactionFileAssets} from './transaction-file-symbols';
import {csvRecords,transactionRows,fileRowIssue,transactionTime,matchDownloadReplacement,type TransactionFileRow} from '../domain/transaction-file';
import {transactionImportRequest,type TransactionImportRequest} from '../domain/transaction-import';
import {treasuryUnitPriceFromTotal} from '../domain/purchase-cost';
import {normalizeTicker} from '../domain/asset-kinds';
import {readInternationalBond} from '../domain/international-bond';
import {readFixedIncomeContract} from '../domain/brazilian-fixed-income';
import {addPosition} from './month-editing';
import {addTransaction} from './position-transactions';
import {ensureDatedMonth} from './month-rollover';
import {cashEnabled,createCashBook,cashRate,cashReferenceRates,readCashLedger} from './cash';
import {replayCash} from '../domain/cash-ledger';
import {requireEnabledCurrencies} from './currency-settings';
import {saveDividend} from './dividends';
import {pendingCashReceipts,confirmCashReceipt} from './cash-receipts';
import {fetchReferenceFxLatest,withReferenceFxCache} from '@/modules/quotes/infrastructure/frankfurter';

const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const cashSides=new Set(['Deposit','Withdrawal','Taxes and Fees','Conversion']);
const equalRow=(a:TransactionFileRow,b:TransactionFileRow)=>{
 const clean=(r:TransactionFileRow)=>({...r,row:0,date:new Date(transactionTime(r.date)).toISOString(),...Object.fromEntries((['quantity','price','commission','amount','toAmount'] as const).map(key=>[key,r[key]===''?'':new Prisma.Decimal(r[key]).toFixed()]))});
 return hash(clean(a))===hash(clean(b));
};
async function snapshot(){
 const db=(await getUserDb())!;
 const [assets,accounts,positions,transactions,cash]=await Promise.all([
  db.asset.findMany({orderBy:{id:'asc'}}),db.account.findMany({orderBy:{id:'asc'}}),
  db.position.findMany({orderBy:[{portfolioMonth:{referenceDate:'desc'}},{id:'asc'}],include:{allocations:true}}),
  db.positionTransaction.findMany({orderBy:{id:'asc'},include:{position:{select:{assetId:true,accountId:true}}}}),
  db.cashMovement.findMany({orderBy:{id:'asc'}}),
 ]);
 const pension=await readPensions();
 return {assets,accounts,positions,transactions,cash,pensionProfile:pension.profile,pensionStatistics:pension.statistics};
}
export async function transactionImportContext(){
 const db=(await getUserDb())!;
 const [catalog,latest,assets]=await Promise.all([getEditingCatalog(),db.portfolioMonth.findFirst({orderBy:{referenceDate:'desc'}}),db.asset.findMany({select:{id:true,name:true,ticker:true,quoteSymbol:true,assetType:true,baseCurrency:true,maturityDate:true}})]);
 if(!latest)throw new Error('Start your portfolio before importing transactions.');
 const quotes=await readMonthQuoteValues(db,latest.referenceDate);
 const fileAssets=await transactionFileAssets(assets);
 return {catalog,assets:fileAssets.map(({id,name,ticker,quoteSymbol,assetType,baseCurrency,maturityDate,fileSymbol,listingExchange})=>({id,name,ticker,quoteSymbol,assetType,baseCurrency,maturityDate,fileSymbol,listingExchange})),month:{id:latest.id,label:latest.referenceDate.toISOString().slice(0,7),isCurrent:latest.referenceDate.toISOString().slice(0,7)===new Date().toISOString().slice(0,7),referenceDate:latest.referenceDate.toISOString(),quotes:[...quotes].map(([symbol,q])=>({symbol,valueBrl:q.valueBrl.toNumber(),instrumentType:q.instrumentType,baseCurrency:q.baseCurrency}))}};
}
class ImportCheck extends Error{constructor(public result:{imported:number;skipped:number;revision:string}){super('Import checked.');}}

/** A check runs the same financial services and then rolls back the entire transaction. */
async function execute(input:TransactionImportRequest,check:boolean,revision?:string,listingReader?:ListingIdentityReader){
 try{return await withReferenceFxCache(()=>inUserTransaction(async()=>{
  const db=(await getUserDb())!,user=await currentUserId();
  await db.$executeRaw`SELECT pg_advisory_xact_lock(${MONTH_ROLLOVER_LOCK_KEY})`;
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user}),hashtext(${'portfolio-edits'}))`;
  const before=await snapshot(),fingerprint=hash(before);

  if(revision&&revision!==fingerprint)throw new Error('The portfolio changed. Review the import again.');
  const exportedRecords=input.replace||input.rows.some(row=>row.id)?csvRecords(await exportTransactionFile(),1_000_001):[];
  const exported=exportedRecords.length>1?transactionRows(exportedRecords,1_000_000):[];
  const originals=new Map(exported.filter(row=>row.id).map(row=>[row.id,row]));
  const fileAssets=await transactionFileAssets(before.assets,listingReader);
  const symbols=new Map<string,string>();
  for(const asset of fileAssets){const raw=['fixed-income','international-bond'].includes(asset.assetType??'')?asset.name:asset.quoteSymbol??asset.ticker??asset.name;if(asset.fileSymbol)for(const currency of ['USD','EUR','BRL'])symbols.set(transactionSymbolKey(raw,currency),asset.fileSymbol);}
  const identity=(symbol:string)=>{const selected=input.bindings[symbol];if(selected&&fileAssets.some(asset=>asset.id===selected))return selected;const assets=matchingFileAssets(symbol,fileAssets);return assets.length===1?assets[0].id:symbol;};
  if(input.replace)input={...input,rows:matchDownloadReplacement(input.rows,exported.filter(row=>cashSides.has(row.side)||symbols.has(transactionSymbolKey(row.symbol,row.currency))),symbols,identity)};
  const duplicate=new Set<string>(),selected=new Set<string>();
  for(const row of input.rows){
   if(duplicate.has(`row:${row.row}`)||row.id&&duplicate.has(row.id))throw new Error('The import contains duplicate row or transaction identifiers.');
   duplicate.add(`row:${row.row}`);if(row.id)duplicate.add(row.id);
   const original=originals.get(row.id);
   if(row.id&&!original)throw new Error(`Row ${row.row}: this Transaction ID is not in this portfolio. Clear it to import a new event.`);
   if(original){if(!equalRow(row,original))throw new Error(`Row ${row.row}: this exported transaction was changed. Clear its Transaction ID to import it as a new event.`);selected.add(row.id);}
  }
  if(input.replace){
   // Existing fixed-income contracts can contain dated receipt-cost adjustments.
   // Reuse complete owned histories exactly; never infer or partially rewrite them.
   const includedAssets=new Set(before.transactions.filter(row=>selected.has(`investment:${row.id}`)).map(row=>row.position.assetId));
   for(const assetId of includedAssets){
    const expected=before.transactions.filter(row=>row.position.assetId===assetId&&originals.has(`investment:${row.id}`));
    if(expected.some(row=>!selected.has(`investment:${row.id}`)))throw new Error('For replacement, include every exported row for each existing asset, or remove that asset from the import.');
   }
   const retained=before.transactions.filter(row=>includedAssets.has(row.position.assetId));
   const retainedIds=new Set(retained.map(row=>row.id));
   for(const row of retained)if(row.transferId&&before.transactions.some(other=>other.transferId===row.transferId&&!retainedIds.has(other.id)))throw new Error('Both sides of a custody transfer must be included.');
   await db.cashMovement.deleteMany();await db.positionTransaction.deleteMany();
   await db.position.deleteMany({where:{assetId:{notIn:[...includedAssets]}}});
   if(retained.length)await db.positionTransaction.createMany({data:retained.map(source=>({id:source.id,userId:source.userId,positionId:source.positionId,kind:source.kind,occurredOn:source.occurredOn,quantity:source.quantity,unitPriceBrl:source.unitPriceBrl,amountBrl:source.amountBrl,note:source.note,transferId:source.transferId,createdAt:source.createdAt}))});
   const retainedCash=before.cash.filter(row=>row.sourceTransactionId?retainedIds.has(row.sourceTransactionId):selected.has(`cash:${row.id}`));
   if(retainedCash.length)await db.cashMovement.createMany({data:retainedCash});
  }
  if(input.rows.some(row=>!row.symbol.startsWith('PENSION:'))&&!await cashEnabled(db)){
   if(before.transactions.some(t=>before.assets.find(a=>a.id===t.position.assetId)?.assetType!=='pension')&&!input.replace)throw new Error('Reconcile the existing investment history with cash before importing.');
   await createCashBook(db);
  }
  let imported=0;const skipped=selected.size;
  const bound=new Map<string,string>(Object.entries(input.bindings));
  const allocations=new Map<string,typeof before.positions[number]['allocations']>();
  for(const position of before.positions){const key=`${position.assetId}:${position.accountId}`;if(position.allocations.length&&!allocations.has(key))allocations.set(key,position.allocations);if(position.allocations.length&&!allocations.has(position.assetId))allocations.set(position.assetId,position.allocations);}
  const rows=input.rows.filter(row=>!row.symbol.startsWith('PENSION:')).sort((a,b)=>a.date.slice(0,10).localeCompare(b.date.slice(0,10))||Number(b.side==='Deposit')-Number(a.side==='Deposit')||Number(b.side==='Split')-Number(a.side==='Split')||transactionTime(a.date)-transactionTime(b.date)||a.row-b.row);
  const preparedRates=new Set<string>();
  for(const row of rows){
   if(selected.has(row.id))continue;
   try{
    const issue=fileRowIssue(row);if(issue)throw new Error(issue);
    if(row.side==='Conversion'&&row.commission==='')throw new Error('Enter the commission, or 0 if none.');
    if(row.notes.length>128)throw new Error('Use at most 128 characters for the note.');
    if(!['Buy','Sell','Conversion'].includes(row.side)&&new Prisma.Decimal(row.commission||0).gt(0))throw new Error('Record this fee as a separate Taxes and Fees movement.');
    const on=row.date.slice(0,10);
    await requireEnabledCurrencies(db,[row.currency,...row.side==='Conversion'?[row.toCurrency,row.feeCurrency||row.currency]:[]]);
    if(!preparedRates.has(on)){
     for(const currency of ['USD','EUR'] as const){
      const known=await db.dailyQuote.findFirst({where:{symbol:currency,quoteDate:{lte:new Date(on),gte:new Date(Date.parse(on)-7*86400000)}},select:{id:true}});
      if(!known){const point=await fetchReferenceFxLatest(currency,on);await db.dailyQuote.createMany({data:[{symbol:currency,baseCurrency:currency,instrumentType:'FIAT',quoteDate:new Date(point.day),valueBrl:point.value,provider:'frankfurter-ecb',fetchedAt:new Date()}],skipDuplicates:true});}
     }
     preparedRates.add(on);
    }
    const month=await ensureDatedMonth(on);
    const matchingAccounts=row.account?before.accounts.filter(a=>a.name===row.account||a.id===row.account):[];
    if(matchingAccounts.length>1)throw new Error('Choose a unique account in the preview.');
    const account=matchingAccounts[0];
    if(row.account&&!account)throw new Error('Choose an existing account or leave Account blank for Main.');
    if(cashSides.has(row.side)){
     if(row.account)throw new Error('Cash movements belong to the portfolio cash ledger. Leave Account blank.');
     const kind=row.side==='Deposit'?'DEPOSIT':row.side==='Withdrawal'?'WITHDRAWAL':row.side==='Conversion'?'EXCHANGE':'TAX_FEE';
     if(kind!=='EXCHANGE'&&new Prisma.Decimal(row.commission||0).gt(0))throw new Error('Record this fee as a separate Taxes and Fees movement.');
     await db.cashMovement.create({data:{userId:SCOPED_USER,sourceKey:`import:${randomUUID()}${row.date.length>10?`|time:${row.date}`:''}`,kind,occurredOn:new Date(on),currency:row.currency,amount:row.amount,fxBrl:await cashRate(db,row.currency,on),...await cashReferenceRates(db,on),note:row.notes||null,...kind==='EXCHANGE'?{toCurrency:row.toCurrency,toAmount:row.toAmount,toFxBrl:await cashRate(db,row.toCurrency as 'USD'|'EUR'|'BRL',on),feeCurrency:row.feeCurrency||row.currency,fee:row.commission||'0'}:{}}});
     imported++;continue;
    }
    let assetId=bound.get(row.symbol);
    if(!assetId){const matches=matchingFileAssets(row.symbol,fileAssets);if(matches.length===1)assetId=matches[0].id;}
    const detail=input.prepared[String(row.row)];
    if(detail){
     if(row.side!=='Buy')throw new Error('Complete asset details on its first purchase.');
     let addition=detail.addition;
     const existingId=bound.get(row.symbol);
     if(existingId&&addition.newAsset){
      if(!addition.purchase)throw new Error('Use a separate Symbol for each fixed-income purchase lot.');
      const existing=await db.asset.findFirstOrThrow({where:{id:existingId}});
      const family=(kind:string|null)=>kind==='crypto'?'crypto':kind==='treasury'?'treasury':'listed';
      if(normalizeTicker(addition.newAsset.kind,addition.newAsset.ticker??'')!==existing.ticker||family(addition.newAsset.kind)!==family(existing.assetType))throw new Error('The completed asset does not match this Symbol.');
      addition={...addition,newAsset:undefined,assetId:existingId};
     }
     if(existingId&&addition.assetId&&existingId!==addition.assetId)throw new Error('Use a separate Symbol for each different asset.');
     if(account&&addition.accountId!==account.id)throw new Error('The completed asset account does not match this row.');
     if(addition.purchase){
      if(addition.purchase.side==='SELL'||addition.valueKind==='amount')throw new Error('Complete the purchase quantity and price, not a sale or balance.');
      if(addition.purchase.occurredOn!==on||addition.purchase.currency!==row.currency||!new Prisma.Decimal(addition.value).eq(row.quantity)||!new Prisma.Decimal(addition.purchase.amountInvested?treasuryUnitPriceFromTotal(addition.purchase.amountInvested,addition.value):addition.purchase.price).eq(row.price)||!new Prisma.Decimal(addition.purchase.commission).eq(row.commission||0))throw new Error('The completed asset details do not match this transaction.');
     }else{
      if(!['fixed-income','international-bond'].includes(addition.newAsset?.kind??''))throw new Error('Complete the required asset purchase details.');
      if(new Prisma.Decimal(row.commission||0).gt(0))throw new Error('For fixed income, enter the total paid in Amount and leave Commission blank.');
      const bond=addition.newAsset?.bondContract;
      if(bond?(bond.settlementDate!==on||bond.currency!==row.currency||!new Prisma.Decimal(bond.totalPaid).eq(row.amount)):(row.currency!=='BRL'||addition.newAsset?.appliedOn!==on||!new Prisma.Decimal(addition.value).eq(row.amount)))throw new Error('The purchase date, currency and total must match the imported row.');
     }
     const prior=new Set((await db.asset.findMany({select:{id:true}})).map(a=>a.id));
     await addPosition({monthId:detail.monthId,addition});
     assetId=addition.assetId??(await db.asset.findMany({select:{id:true}})).find(a=>!prior.has(a.id))?.id;
     if(!assetId)throw new Error('The completed asset could not be identified.');
     if(row.notes||row.date.length>10){const tx=await db.positionTransaction.findFirstOrThrow({where:{position:{assetId},occurredOn:new Date(on)},orderBy:[{createdAt:'desc'},{id:'desc'}]});await db.positionTransaction.update({where:{id:tx.id},data:{note:(tx.note??'')+(row.date.length>10?` Imported execution ${row.date}; source row ${row.row}.`:'')+(row.notes?` User note (encoded): ${encodeURIComponent(row.notes)}`:'')}});}
     const created=await db.asset.findFirstOrThrow({where:{id:assetId}});
     const enriched=(await transactionFileAssets([created],listingReader))[0];
     const createdIssue=fileListingIssue(row.symbol,enriched);if(createdIssue)throw new Error(createdIssue);
     if(!fileAssets.some(value=>value.id===created.id))fileAssets.push(enriched);
     bound.set(row.symbol,assetId);imported++;continue;
    }
    if(!assetId)throw new Error('Complete this asset in the import preview, or remove it.');
    const asset=await db.asset.findFirst({where:{id:assetId}});if(!asset)throw new Error('Choose an owned asset.');
    const listed=fileAssets.find(value=>value.id===assetId);
    const listedIssue=fileListingIssue(row.symbol,listed??asset);if(listedIssue)throw new Error(listedIssue);
    if(row.side==='Buy'&&['fixed-income','international-bond'].includes(asset.assetType??'')&&!await db.positionTransaction.findFirst({where:{position:{assetId}},select:{id:true}})){
     const fixed=readFixedIncomeContract(asset.fixedIncomeContract),bond=readInternationalBond(asset.fixedIncomeContract);
     if(new Prisma.Decimal(row.commission||0).gt(0))throw new Error('For fixed income, enter the total paid in Amount and leave Commission blank.');
     if(bond){
      if(bond.settlementDate!==on||bond.currency!==row.currency||!new Prisma.Decimal(bond.totalPaid).eq(row.amount)||!new Prisma.Decimal(bond.faceAmount).div(bond.faceValuePerBond??1000).eq(row.quantity))throw new Error('The purchase date, currency and total must match the imported row.');
      await addPosition({monthId:month.id,importAssetId:asset.id,addition:{accountId:account?.id,value:bond.faceAmount,strategy:null,allocations:[],newAsset:{name:asset.name,kind:'international-bond',ticker:null,maturityDate:bond.maturityDate,quoteCheckToken:null,manualPriceBrl:null,treasuryMarketRequested:Boolean(bond.treasuryMarket),bondContract:{...bond,costEvents:[],treasuryMarket:undefined,valuationMode:'Cost',quotes:[]}}}});
     }else if(fixed&&asset.appliedOn&&asset.maturityDate){
      if(row.currency!=='BRL'||asset.appliedOn.toISOString().slice(0,10)!==on||!fixed.purchaseQuantity||!new Prisma.Decimal(fixed.purchaseQuantity).eq(row.quantity))throw new Error('Complete the fixed-income purchase details in the preview.');
      await addPosition({monthId:month.id,importAssetId:asset.id,addition:{accountId:account?.id,value:row.amount,strategy:null,allocations:[],newAsset:{name:asset.name,kind:'fixed-income',ticker:null,maturityDate:asset.maturityDate.toISOString().slice(0,10),appliedOn:on,quoteCheckToken:null,manualPriceBrl:null,fixedIncomeContract:fixed}}});
     }else throw new Error('Complete the required asset purchase details.');
     if(row.notes){const tx=await db.positionTransaction.findFirstOrThrow({where:{position:{assetId},occurredOn:new Date(on)},orderBy:[{createdAt:'desc'},{id:'desc'}]});await db.positionTransaction.update({where:{id:tx.id},data:{note:(tx.note??'')+` User note (encoded): ${encodeURIComponent(row.notes)}`}});}
     imported++;continue;
    }
    if(row.side==='Split'){await addStockSplit({monthId:month.id,assetId:asset.id,date:on,numerator:row.quantity,denominator:row.price,note:row.notes});imported++;continue;}
    if(row.side==='Buy'||row.side==='Sell'){
     if(!asset.quoteSymbol||['fixed-income','international-bond'].includes(asset.assetType??'')){
      if(row.side!=='Sell')throw new Error('Complete the fixed-income purchase details in the preview.');
      if(new Prisma.Decimal(row.commission||0).gt(0))throw new Error('Record this fee as a separate Taxes and Fees movement.');
      const position=await db.position.findFirst({where:{portfolioMonthId:month.id,assetId,...account?{accountId:account.id}:{}}});
      if(!position||asset.assetType==='international-bond')throw new Error('Use Redemption for a bond repayment.');
      if(row.currency!=='BRL')throw new Error('Brazilian fixed income uses BRL.');
      await addTransaction({monthId:month.id,transaction:{positionId:position.id,kind:'WITHDRAWAL',occurredOn:on,quantity:null,unitPriceBrl:null,amountBrl:row.amount}});
      const source=await db.positionTransaction.findFirstOrThrow({where:{positionId:position.id,kind:'WITHDRAWAL',occurredOn:new Date(on)},orderBy:[{createdAt:'desc'},{id:'desc'}]});
      if(row.quantity){const first=await db.positionTransaction.findFirstOrThrow({where:{position:{assetId},kind:'CONTRIBUTION'},orderBy:{occurredOn:'asc'}});const contract=readFixedIncomeContract(asset.fixedIncomeContract);if(!contract?.purchaseQuantity||!source.quantity.mul(contract.purchaseQuantity).div(first.quantity).minus(row.quantity).abs().lte('0.00000001'))throw new Error('The quantity does not match the dated contract withdrawal. Leave Quantity blank to use the contract calculation.');}
      if(row.notes)await db.positionTransaction.update({where:{id:source.id},data:{note:` User note (encoded): ${encodeURIComponent(row.notes)}`}});
     }else{
      if(row.commission==='')throw new Error('Enter the commission, or 0 if none.');
      if(!row.quantity||!row.price)throw new Error('Enter the asset, a positive quantity and execution price.');
      const native=asset.assetType==='crypto'?'USD':asset.baseCurrency;
      if(native!==row.currency)throw new Error('The trade currency must match the asset currency.');
      const requested=new Prisma.Decimal(row.quantity).mul(row.price).plus(new Prisma.Decimal(row.commission||0).mul(row.side==='Sell'?-1:1)).toDecimalPlaces(2);
      if(row.amount&&!requested.eq(row.amount))throw new Error('Amount must equal quantity × price, including the commission.');
      await addPosition({monthId:month.id,addition:{assetId,accountId:account?.id,value:row.quantity,strategy:null,allocations:(allocations.get(account?`${assetId}:${account.id}`:assetId)??[]).map(part=>({assetClass:part.assetClass,subclass:part.subclass,duration:part.duration,weightPercent:part.weight.mul(100).toFixed(),ratePercent:part.ratePercent?.toFixed()??null})),purchase:{occurredOn:on,currency:row.currency,price:row.price,commission:row.commission||'0',side:row.side==='Sell'?'SELL':'BUY'}}});
      if(row.notes||row.date.length>10){const tx=await db.positionTransaction.findFirstOrThrow({where:{position:{assetId},occurredOn:new Date(on)},orderBy:[{createdAt:'desc'},{id:'desc'}]});await db.positionTransaction.update({where:{id:tx.id},data:{note:(tx.note??'')+(row.date.length>10?` Imported execution ${row.date}; source row ${row.row}.`:'')+(row.notes?` User note (encoded): ${encodeURIComponent(row.notes)}`:'')}});}
     }
    }else if(row.side==='Dividend'){
     if(new Prisma.Decimal(row.commission||0).gt(0))throw new Error('Enter the net dividend Amount, with Commission blank or zero.');
     await saveDividend(month.id,{assetId,date:on,currency:row.currency,amount:row.amount,note:row.notes,requestId:randomUUID()},undefined,row.scheduledDate||on);
    }else if(row.side==='Coupon'||row.side==='Redemption'){
     const candidates=(await pendingCashReceipts(db,new Date().toISOString().slice(0,10))).filter(p=>p.assetId===assetId&&p.kind===(row.side==='Coupon'?'COUPON':'REDEMPTION')&&p.scheduledOn===(row.scheduledDate||on)&&(!account||p.accountId===account.id));
     if(candidates.length!==1||candidates[0].currency!==row.currency)throw new Error('Choose the exact scheduled payment date and its contract currency.');
     await confirmCashReceipt(month.id,{key:candidates[0].key,date:on,amount:row.amount});
     if(row.notes)await db.cashMovement.updateMany({where:{sourceKey:candidates[0].key},data:{note:row.notes}});
    }else throw new Error('This legacy movement can only be restored with its unchanged exported Transaction ID.');
    if(row.date.length>10&&['Dividend','Coupon','Redemption'].includes(row.side)){
     const source=await db.positionTransaction.findFirstOrThrow({where:{position:{assetId},occurredOn:new Date(on)},orderBy:[{createdAt:'desc'},{id:'desc'}]});
     const note=source.note??'',tail=/ User note: (".*")$/.exec(note)?.[0]??'';
     const marker=` Imported execution ${row.date}; source row ${row.row}.`;
     await db.positionTransaction.update({where:{id:source.id},data:{note:(tail?note.slice(0,-tail.length):note)+marker+tail}});
    }
    imported++;
   }catch(error){throw new Error(`Row ${row.row}: ${error instanceof Error&&!/Prisma/.test(error.name)?error.message:'Import failed. No changes were saved.'}`);}
  }
  imported += await importPensionFileRows(input.rows.filter(row=>row.symbol.startsWith('PENSION:')),input.pensions??{},input.bindings,input.replace);
  const finalLedger=await readCashLedger(db);
  await requireEnabledCurrencies(db,finalLedger.legs.map(leg=>leg.currency));
  replayCash(finalLedger.legs);
  const result={imported,skipped,revision:fingerprint};
  if(check)throw new ImportCheck(result);
  return result;
 }));}catch(error){if(check&&error instanceof ImportCheck)return error.result;throw error;}
}
function signature(value:string){const secret=process.env.BETTER_AUTH_SECRET;if(!secret)throw new Error('Import signing is unavailable.');return createHmac('sha256',secret).update(`portfolio:transaction-import:v1\n${value}`).digest('base64url');}
export async function checkTransactionImport(input:unknown,listingReader?:ListingIdentityReader){
 const parsed=transactionImportRequest.parse(input),planHash=hash(parsed),result=await execute(structuredClone(parsed),true,undefined,listingReader),user=await currentUserId();
 const claims=Buffer.from(JSON.stringify({user,portfolio:await currentPortfolioId(),plan:planHash,revision:result.revision,expires:Date.now()+15*60*1000})).toString('base64url');
 return {...result,token:`${claims}.${signature(claims)}`};
}
export async function applyTransactionImport(input:unknown,token:string,listingReader?:ListingIdentityReader){
 const parsed=transactionImportRequest.parse(input),[claims,mac]=token.split('.');
 if(!claims||!mac||token.length>2048)throw new Error('Review the import before confirming.');
 const expected=Buffer.from(signature(claims)),actual=Buffer.from(mac);
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw new Error('Review the import before confirming.');
 const payload=JSON.parse(Buffer.from(claims,'base64url').toString()) as {user:string;portfolio:string;plan:string;revision:string;expires:number};
 if(payload.portfolio!==await currentPortfolioId()||payload.user!==await currentUserId()||payload.expires<Date.now()||payload.plan!==hash(parsed))throw new Error('The import changed or expired. Review it again.');
 return execute(parsed,false,payload.revision,listingReader);
}
