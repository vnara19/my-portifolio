import {readIrishPension} from '../domain/irish-pension';
import {pensionCsvRows} from '../domain/pension-csv';
import type {ListingIdentityReader} from '@/modules/quotes/application/listing-identity';
import {getUserDb} from '@/lib/user-db';
import {readInternationalBond} from '../domain/international-bond';
import {readFixedIncomeContract} from '../domain/brazilian-fixed-income';
import {Prisma} from '@/generated/prisma/browser';
import {transactionsCsv} from '../domain/transactions-csv';
import {transactionDownloadCsv} from '../domain/transaction-file';
import {transactionSymbolKey} from '../domain/transaction-symbol';
import {transactionFileAssets} from './transaction-file-symbols';

export class TransactionExportIdentityError extends Error{
 constructor(public symbol:string){super('Confirm the listing exchange before exporting.');}
}
/** Full dated history, independent of filters. Read each contract once, not once per trade. */
export async function exportTransactionFile(options:{download?:boolean;listingReader?:ListingIdentityReader}={}){
 const db=await getUserDb();if(!db)throw new Error('Database unavailable.');
 const [rows,rates,accounts,cash,assets]=await Promise.all([
  db.positionTransaction.findMany({orderBy:[{occurredOn:'asc'},{createdAt:'asc'},{id:'asc'}],include:{position:{select:{assetId:true,accountId:true}}}}),
  db.dailyQuote.findMany({where:{symbol:{in:['USD','EUR']}},orderBy:{quoteDate:'asc'},select:{symbol:true,quoteDate:true,valueBrl:true}}),
  db.account.findMany({select:{id:true,name:true}}),
  db.cashMovement.findMany({orderBy:[{occurredOn:'asc'},{createdAt:'asc'},{id:'asc'}]}),
  db.asset.findMany({select:{id:true,name:true,ticker:true,quoteSymbol:true,baseCurrency:true,assetType:true,maturityDate:true,fixedIncomeContract:true}}),
 ]);
 const ordinaryRows=rows.filter(row=>assets.find(a=>a.id===row.position.assetId)?.assetType!=="pension");
 const byAsset=new Map(assets.map(asset=>[asset.id,{...asset,bond:readInternationalBond(asset.fixedIncomeContract),fixed:readFixedIncomeContract(asset.fixedIncomeContract)}]));
 const receipts=new Map(cash.filter(row=>row.sourceTransactionId).map(row=>[row.sourceTransactionId!,row]));
 const names=new Map(accounts.map(a=>[a.id,a.name]));
 const acquisitions=new Map<string,InstanceType<typeof Prisma.Decimal>>();
 for(const row of rows){const key=`${row.position.assetId}:${row.position.accountId}`;if(row.kind==='CONTRIBUTION'&&!acquisitions.has(key))acquisitions.set(key,row.quantity);}
 const securities=(row:typeof rows[number])=>{
  const {bond,fixed}=byAsset.get(row.position.assetId)!;
  if(bond)return row.quantity.div(bond.faceValuePerBond??1000).toFixed();
  if(fixed){const first=acquisitions.get(`${row.position.assetId}:${row.position.accountId}`);return first?.gt(0)&&fixed.purchaseQuantity?row.quantity.mul(new Prisma.Decimal(fixed.purchaseQuantity)).div(first).toFixed():null;}
  return undefined;
 };
 const canonical=transactionsCsv(ordinaryRows.map(row=>({...row,securityQuantity:securities(row),scheduledDate:receipts.get(row.id)?.scheduledOn?.toISOString().slice(0,10),userNote:receipts.get(row.id)?.note,quantity:row.quantity.toFixed(),unitPriceBrl:row.unitPriceBrl?.toFixed()??null,amountBrl:row.amountBrl.toFixed(),asset:byAsset.get(row.position.assetId)!,account:names.get(row.position.accountId)??''})),rates.map(rate=>({day:rate.quoteDate.toISOString().slice(0,10),currency:rate.symbol,rate:rate.valueBrl.toFixed()})),cash.filter(row=>['DEPOSIT','WITHDRAWAL','EXCHANGE','TAX_FEE'].includes(row.kind)).map(row=>({id:row.id,date:(/\|time:(.+)$/.exec(row.sourceKey??'')?.[1]?.slice(0,10)===row.occurredOn.toISOString().slice(0,10)?/\|time:(.+)$/.exec(row.sourceKey??'')![1]:row.occurredOn.toISOString().slice(0,10)),currency:row.currency,amount:row.amount.toFixed(),side:row.kind==='EXCHANGE'?'Conversion':row.kind==='DEPOSIT'?'Deposit':row.kind==='TAX_FEE'?'Taxes and Fees':'Withdrawal',note:row.note,fee:row.kind==='EXCHANGE'?row.fee.toFixed():undefined,toCurrency:row.toCurrency,toAmount:row.toAmount?.toFixed(),feeCurrency:row.feeCurrency})));
 if(!options.download)return canonical;
 const used=new Set(ordinaryRows.map(row=>row.position.assetId));
 const enriched=await transactionFileAssets(assets.filter(asset=>used.has(asset.id)),options.listingReader);
 const symbols=new Map<string,string>();
 for(const asset of enriched){
  const raw=['fixed-income','international-bond'].includes(asset.assetType??'')?asset.name:asset.quoteSymbol??asset.ticker??asset.name;
  if(!asset.fileSymbol)throw new TransactionExportIdentityError(asset.ticker??asset.name);
  for(const currency of ['USD','EUR','BRL'])symbols.set(transactionSymbolKey(raw,currency),asset.fileSymbol);
 }
 const csv=transactionDownloadCsv(canonical,symbols);
 const pensions=assets.flatMap(asset=>{const plan=readIrishPension(asset.fixedIncomeContract);return plan?[pensionCsvRows(asset.name,plan)]:[];}).filter(Boolean).join("\r\n");
 return csv+(pensions?pensions+"\r\n":"");

}
