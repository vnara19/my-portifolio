import { z } from 'zod';
import { Prisma } from '@/generated/prisma/browser';
import { csvCell } from './positions-csv';
export const TRANSACTION_FILE_LIMIT=25*1024*1024;
export const TRANSACTION_ROW_LIMIT=5000;
export const FILE_SIDES=['Buy','Sell','Deposit','Withdrawal','Taxes and Fees','Conversion','Dividend','Coupon','Redemption','Opening Balance','Capitalized Income','Income','Automatic Maturity','Transfer In','Transfer Out','Accrued Interest'] as const;
export const TRANSACTION_FILE_HEADERS=['Symbol','Side','Qty','Fill Price','Commission','Closing Time','Currency','Amount','Notes','To Currency','To Amount','Fee Currency','Scheduled Date','Transaction ID','Account'] as const;
const number=z.string().max(72).refine(s=>s===''||/^\d+(?:\.\d+)?$/.test(s)&&new Prisma.Decimal(s).isFinite()&&new Prisma.Decimal(s).lt('1e22')&&new Prisma.Decimal(s).decimalPlaces()<=40,'Enter a non-negative number.');
export function transactionTime(value:string){
 const match=/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}):(\d{2})(\.\d{1,3})?Z?)?$/.exec(value);
 if(!match)return NaN;
 const normalized=`${match[1]}T${(match[2]??'0').padStart(2,'0')}:${match[3]??'00'}:${match[4]??'00'}${match[5]??''}Z`;
 const time=Date.parse(normalized);return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===match[1]?time:NaN;
}
export const transactionFileRow=z.object({
 row:z.number().int().min(2),symbol:z.string().trim().max(120),side:z.enum(FILE_SIDES),quantity:number,price:number,commission:number,
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}(?:[ T]\d{1,2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z)?)?$/).refine(s=>Number.isFinite(transactionTime(s))&&s.slice(0,10)>='2000-01-01'&&s.slice(0,10)<=new Date().toISOString().slice(0,10),'Enter a valid date no later than today.'),
 currency:z.enum(['USD','EUR','BRL']),amount:number,notes:z.string().max(2048),toCurrency:z.enum(['USD','EUR','BRL','']),toAmount:number,feeCurrency:z.enum(['USD','EUR','BRL','']),scheduledDate:z.string().max(10),id:z.string().max(80),account:z.string().max(80),
});
export type TransactionFileRow=z.infer<typeof transactionFileRow>;
const keys=['symbol','side','quantity','price','commission','date','currency','amount','notes','toCurrency','toAmount','feeCurrency','scheduledDate','id','account'] as const;
/** Strict RFC 4180 parser, bounded before workbook or API processing. */
export function csvRecords(text:string,limit=TRANSACTION_ROW_LIMIT+1):string[][]{
 const rows:string[][]=[];let row:string[]=[],value='',quoted=false,closed=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;}
  else if(c==='"'){if(value||closed)throw new Error('Invalid CSV quotation.');quoted=true;}
  else if(c===','||c==='\n'||c==='\r'){
   row.push(value);value='';closed=false;
   if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(Boolean))rows.push(row);row=[];if(rows.length>limit)throw new Error('Import at most 5,000 rows at a time.');}
  }else{if(closed)throw new Error('Invalid CSV quotation.');value+=c;}
  if(value.length>32767)throw new Error('A spreadsheet cell is too long.');
 }
 if(quoted)throw new Error('Invalid CSV quotation.');
 row.push(value);if(row.some(Boolean))rows.push(row);
 return rows;
}
export function transactionRows(records:string[][],limit=TRANSACTION_ROW_LIMIT):TransactionFileRow[]{
 if(records.length<2||records.length>limit+1)throw new Error('Choose a file with 1 to 5,000 transaction rows.');
 const header=records[0].map(v=>v.trim());
 if(new Set(header).size!==header.length||TRANSACTION_FILE_HEADERS.slice(0,9).some(h=>!header.includes(h)))throw new Error('Use the portfolio example with Currency, Amount and Notes columns.');
 if(header.some(h=>!TRANSACTION_FILE_HEADERS.includes(h as typeof TRANSACTION_FILE_HEADERS[number])))throw new Error('The file contains unknown columns. Use the portfolio example.');
 return records.slice(1).map((cells,i)=>{
  if(cells.length!==header.length)throw new Error(`Row ${i+2}: the number of cells does not match the header.`);
  const row=Object.fromEntries([['row',i+2],...keys.map((key,j)=>[key,cells[header.indexOf(TRANSACTION_FILE_HEADERS[j])]??''])]) as TransactionFileRow;
  const cash=/^CASH:(USD|EUR|BRL)$/.exec(row.symbol);
  if(cash){
   if(row.currency&&row.currency!==cash[1])throw new Error('The cash symbol and currency must match.');
   row.currency=cash[1] as TransactionFileRow['currency'];row.symbol=cash[1];
  }
  return row;
 });
}
const cashFieldOnly=(side:string)=>['Deposit','Withdrawal','Taxes and Fees','Conversion','Dividend','Coupon','Redemption'].includes(side);
export function fileRowIssue(row:TransactionFileRow):string|null{
 const valid=transactionFileRow.safeParse(row);if(!valid.success){const key=valid.error.issues[0]?.path[0];return key==='side'?'Choose a valid movement.':key==='currency'||key==='toCurrency'||key==='feeCurrency'?'Choose a supported currency.':valid.error.issues[0]?.message??'Review this row.';}
 const positive=(s:string)=>Boolean(s)&&new Prisma.Decimal(s).gt(0);
 if((row.side==='Buy'||row.side==='Sell'&&!positive(row.amount))&&(!row.symbol||!positive(row.quantity)||!positive(row.price)))return 'Enter the asset, a positive quantity and execution price.';
 if(['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.side)&&row.symbol&&row.symbol!==row.currency)return 'Use the currency code or leave Symbol blank for cash movements.';
 if(cashFieldOnly(row.side)&&[row.quantity,row.price].some(s=>s!==''&&new Prisma.Decimal(s).gt(0)))return 'Leave Quantity and Fill Price blank for cash movements and receipts.';
 if(!['Buy','Sell','Opening Balance','Automatic Maturity','Transfer In','Transfer Out','Capitalized Income'].includes(row.side)&&!positive(row.amount))return 'Enter a positive transaction amount.';
 if(row.side==='Conversion'&&(!row.toCurrency||row.currency===row.toCurrency||!positive(row.toAmount)))return 'Choose two different currencies and positive exchanged amounts.';
 if(!['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.side)&&!row.symbol)return 'Choose the asset.';
 if(row.scheduledDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(row.scheduledDate)||!Number.isFinite(Date.parse(row.scheduledDate))||new Date(row.scheduledDate).toISOString().slice(0,10)!==row.scheduledDate))return 'Review the scheduled payment date.';
 return null;
}
export function transactionFileCsv(rows:TransactionFileRow[]){return '\uFEFF'+[TRANSACTION_FILE_HEADERS,...rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';}
/** Public worksheet: common fields first, meaningful optional data only, no database IDs. */
export function transactionDownloadCsv(canonical:string){
 const records=csvRecords(canonical,1_000_001),header=records[0];
 const rows=records.slice(1).map(cells=>Object.fromEntries(header.map((key,i)=>[key,cells[i]??''])));
 const included=[...TRANSACTION_FILE_HEADERS.slice(0,9),...(['To Currency','To Amount','Fee Currency','Scheduled Date','Account'] as const).filter(key=>rows.some(row=>{
  if(key==='Scheduled Date')return row[key]&&row[key]!==row['Closing Time'].slice(0,10);
  if(key==='Account')return row[key]&&row[key]!=='Main';
  return Boolean(row[key]);
 }))];
 return '\uFEFF'+[included,...rows.map(row=>{
  if(['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.Side)){
   row.Symbol=`CASH:${row.Currency}`;row.Currency='';
  }
  if(row.Account==='Main')row.Account='';
  if(row['Scheduled Date']===row['Closing Time'].slice(0,10))row['Scheduled Date']='';
  return included.map(key=>row[key]);
 })].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
/** Reuse exact owned records during replacement without exposing identifiers in a worksheet. */
export function matchDownloadReplacement(rows:TransactionFileRow[],originals:TransactionFileRow[]){
 if(!originals.length)return rows;
 const visible=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv(originals)),1_000_001),1_000_000);
 const signature=(row:TransactionFileRow)=>JSON.stringify({...row,row:0,id:'',date:Number.isFinite(transactionTime(row.date))?new Date(transactionTime(row.date)).toISOString():row.date,...Object.fromEntries((['quantity','price','commission','amount','toAmount'] as const).map(key=>[key,/^\d+(?:\.\d+)?$/.test(row[key])?new Prisma.Decimal(row[key]).toFixed():row[key]]))});
 const candidates=new Map<string,TransactionFileRow[]>();
 const reserved=new Set(rows.filter(row=>row.id).map(row=>row.id));
 visible.forEach((row,i)=>{if(reserved.has(originals[i].id))return;const key=signature(row);const bucket=candidates.get(key)??[];bucket.push(originals[i]);candidates.set(key,bucket);});
 return rows.map(row=>{if(row.id)return row;const match=candidates.get(signature(row))?.shift();return match?{...match,row:row.row}:row;});
}
export function transactionExample(){
 const blank={row:2,symbol:'',quantity:'',price:'',commission:'0',date:'2026-01-05',currency:'USD',amount:'',notes:'',toCurrency:'',toAmount:'',feeCurrency:'',scheduledDate:'',id:'',account:''} as const;
 return transactionDownloadCsv(transactionFileCsv([
 {...blank,side:'Deposit',amount:'1500'},
 {...blank,symbol:'AAPL',side:'Buy',quantity:'2',price:'200',amount:'400'},
 {...blank,symbol:'AAPL',side:'Sell',quantity:'1',price:'210',amount:'210'},
 {...blank,symbol:'BTC',side:'Buy',quantity:'0.001',price:'100000',amount:'100'},
 {...blank,symbol:'VOO',side:'Buy',quantity:'1',price:'100',amount:'100'},
 {...blank,currency:'BRL',side:'Deposit',amount:'1000'},
 {...blank,symbol:'My CDB',currency:'BRL',side:'Buy',quantity:'3',price:'100',amount:'300'},
 {...blank,symbol:'Bond Example',side:'Buy',quantity:'1',price:'950',amount:'950'},
 {...blank,symbol:'AAPL',side:'Dividend',amount:'5'},
 {...blank,side:'Conversion',amount:'100',toCurrency:'EUR',toAmount:'90',feeCurrency:'USD',commission:'1'},
 {...blank,side:'Taxes and Fees',amount:'2'},
 {...blank,side:'Withdrawal',amount:'50'},
 ]));
}
