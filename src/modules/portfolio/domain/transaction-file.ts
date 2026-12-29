import {PENSION_FILE_SIDES,pensionFileIssue} from './pension-file';
import { z } from 'zod';
import { Prisma } from '@/generated/prisma/browser';
import { csvCell } from './positions-csv';
import {listingVenue} from '@/modules/quotes/domain/listing-venue';
import {transactionSymbolKey} from './transaction-symbol';
export const TRANSACTION_FILE_LIMIT=25*1024*1024;
export const TRANSACTION_ROW_LIMIT=5000;
export const FILE_SIDES=[...PENSION_FILE_SIDES,'Split','Buy','Sell','Deposit','Withdrawal','Taxes and Fees','Conversion','Dividend','Coupon','Redemption','Opening Balance','Capitalized Income','Income','Automatic Maturity','Transfer In','Transfer Out','Accrued Interest'] as const;
export const TRANSACTION_DOWNLOAD_HEADERS=['Symbol','Side','Qty','Fill Price','Commission','Closing Time','Notes'] as const;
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
const receiptSides=new Set(['Deposit','Withdrawal','Taxes and Fees','Dividend','Coupon','Redemption','Income','Accrued Interest']);
const cashSides=new Set(['Deposit','Withdrawal','Taxes and Fees','Conversion']);
function compactAmount(row:TransactionFileRow){
 if(!number.safeParse(row.quantity).success||!number.safeParse(row.price).success||!number.safeParse(row.commission).success||!row.quantity)return '';
 if(row.side==='Split')return '0';
 if(row.side==='Conversion')return row.quantity;
 if(receiptSides.has(row.side))return new Prisma.Decimal(row.quantity).mul(row.price||'1').toFixed();
 if(!row.price)return '';
 return new Prisma.Decimal(row.quantity).mul(row.price).plus(new Prisma.Decimal(row.commission||0).mul(row.side==='Sell'?-1:1)).toDecimalPlaces(2).toFixed();
}
function readCompactRow(row:TransactionFileRow){
 row.symbol=row.symbol.trim();
 const qualified=listingVenue(row.symbol);if(row.symbol.includes(':')&&qualified)row.symbol=`${qualified.exchange}:${qualified.ticker}`;
 const cash=/^\$?CASH:([A-Z]{3})(?:>([A-Z]{3}))?$/.exec(row.symbol);
 const asset=/^(.*)\/([A-Z]{3})$/.exec(row.symbol);
 const crypto=/^CRYPTO:(.+?)(USD|EUR|BRL)$/.exec(row.symbol);
 if(cash){row.symbol=cash[1];row.currency=cash[1] as TransactionFileRow['currency'];row.toCurrency=(cash[2]??'') as TransactionFileRow['toCurrency'];}
 else if(crypto){row.currency=crypto[2] as TransactionFileRow['currency'];}
 else if(asset){row.symbol=asset[1];row.currency=asset[2] as TransactionFileRow['currency'];}
 else if(row.symbol.startsWith('PENSION:'))row.currency='EUR';
 else if(/^(?:TESOURO|FIXED):/.test(row.symbol))row.currency='BRL';
 const fee=/^(\d+(?:\.\d+)?)\s+([A-Z]{3})$/.exec(row.commission);
 if(fee){row.commission=fee[1];row.feeCurrency=fee[2] as TransactionFileRow['feeCurrency'];}
 else if(row.side==='Conversion')row.feeCurrency=row.currency;
 if(row.side==='Conversion')row.toAmount=row.price;
 row.amount=row.amount||compactAmount(row);
 if(receiptSides.has(row.side)||row.side==='Conversion'){row.quantity='';row.price='';}
 return row;
}
export function transactionRows(records:string[][],limit=TRANSACTION_ROW_LIMIT):TransactionFileRow[]{
 if(records.length<2||records.length>limit+1)throw new Error('Choose a file with 1 to 5,000 transaction rows.');
 const header=records[0].map(v=>v.trim());
 const legacy=header.some(h=>['Currency','Amount','To Currency','To Amount','Fee Currency','Scheduled Date','Transaction ID','Account'].includes(h));
 const required=legacy?TRANSACTION_FILE_HEADERS.slice(0,9):TRANSACTION_DOWNLOAD_HEADERS.slice(0,6);
 if(new Set(header).size!==header.length||required.some(h=>!header.includes(h)))throw new Error('Use the portfolio example with Symbol, Side, Qty, Fill Price, Commission and Closing Time.');
 if(header.some(h=>!TRANSACTION_FILE_HEADERS.includes(h as typeof TRANSACTION_FILE_HEADERS[number])))throw new Error('The file contains unknown columns. Use the portfolio example.');
 return records.slice(1).map((cells,i)=>{
  if(cells.length!==header.length)throw new Error(`Row ${i+2}: the number of cells does not match the header.`);
  const row=Object.fromEntries([['row',i+2],...keys.map((key,j)=>[key,cells[header.indexOf(TRANSACTION_FILE_HEADERS[j])]??''])]) as TransactionFileRow;
  if(!legacy)return readCompactRow(row);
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
 if(row.symbol.startsWith('PENSION:'))return pensionFileIssue(row);
 const positive=(s:string)=>Boolean(s)&&new Prisma.Decimal(s).gt(0);
 if(row.side==='Split')return row.symbol&&positive(row.quantity)&&positive(row.price)&&!new Prisma.Decimal(row.quantity).eq(row.price)&&!new Prisma.Decimal(row.commission||0).gt(0)?null:'Enter a positive split ratio and zero commission.';
 if((row.side==='Buy'||row.side==='Sell'&&!positive(row.amount))&&(!row.symbol||!positive(row.quantity)||!positive(row.price)))return 'Enter the asset, a positive quantity and execution price.';
 if(['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.side)&&row.symbol&&row.symbol!==row.currency)return 'Use the currency code or leave Symbol blank for cash movements.';
 if(cashFieldOnly(row.side)&&[row.quantity,row.price].some(s=>s!==''&&new Prisma.Decimal(s).gt(0)))return 'Leave Quantity and Fill Price blank for cash movements and receipts.';
 if(!['Buy','Sell','Opening Balance','Automatic Maturity','Transfer In','Transfer Out','Capitalized Income'].includes(row.side)&&!positive(row.amount))return 'Enter a positive transaction amount.';
 if(row.side!=='Conversion'&&row.feeCurrency&&row.feeCurrency!==row.currency)return 'The commission currency must match the transaction currency.';
 if(row.side==='Conversion'&&(!row.toCurrency||row.currency===row.toCurrency||!positive(row.toAmount)))return 'Choose two different currencies and positive exchanged amounts.';
 if(!['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.side)&&!row.symbol)return 'Choose the asset.';
 if(row.scheduledDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(row.scheduledDate)||!Number.isFinite(Date.parse(row.scheduledDate))||new Date(row.scheduledDate).toISOString().slice(0,10)!==row.scheduledDate))return 'Review the scheduled payment date.';
 return null;
}
export function transactionFileCsv(rows:TransactionFileRow[]){return '\uFEFF'+[TRANSACTION_FILE_HEADERS,...rows.map(row=>keys.map(key=>row[key]))].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';}
/** Seven public columns; movements reuse quantities/prices according to their meaning. */
export function transactionDownloadCsv(canonical:string,symbols:ReadonlyMap<string,string>=new Map()){
 const records=csvRecords(canonical,1_000_001),header=records[0];
 const rows=records.slice(1).map(cells=>Object.fromEntries([['row',0],...keys.map((key,j)=>[key,cells[header.indexOf(TRANSACTION_FILE_HEADERS[j])]??''])]) as TransactionFileRow);
 const output=rows.map(row=>{
  const venue=listingVenue(row.symbol);
  const symbol=cashSides.has(row.side)?`$CASH:${row.currency}${row.side==='Conversion'?`>${row.toCurrency}`:''}`:symbols.get(transactionSymbolKey(row.symbol,row.currency))??(/^(?:PENSION|CRYPTO|TESOURO|FIXED|BOND):/.test(row.symbol)?row.symbol:venue?`${venue.exchange}:${venue.ticker}`:null);
  if(!symbol)throw new Error('Confirm the listing exchange before exporting.');
  const quantity=row.side==='Conversion'||receiptSides.has(row.side)?row.amount:row.quantity;
  const price=row.side==='Conversion'?row.toAmount:receiptSides.has(row.side)?'1':row.price;
  const commission=row.side==='Conversion'&&row.feeCurrency&&row.feeCurrency!==row.currency?`${row.commission||'0'} ${row.feeCurrency}`:row.commission;
  return [symbol,row.side,quantity,price,commission,row.date,row.notes];
 });
 return '\uFEFF'+[TRANSACTION_DOWNLOAD_HEADERS,...output].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
/** Reuse exact owned records during replacement without exposing identifiers in a worksheet. */
export function matchDownloadReplacement(rows:TransactionFileRow[],originals:TransactionFileRow[],symbols:ReadonlyMap<string,string>=new Map(),identity:(symbol:string)=>string=value=>value){
 if(!originals.length)return rows;
 const visible=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv(originals),symbols),1_000_001),1_000_000);
 const signature=(row:TransactionFileRow)=>JSON.stringify({...row,row:0,id:'',symbol:identity(row.symbol),date:Number.isFinite(transactionTime(row.date))?new Date(transactionTime(row.date)).toISOString():row.date,...Object.fromEntries((['quantity','price','commission','amount','toAmount'] as const).map(key=>[key,/^\d+(?:\.\d+)?$/.test(row[key])?new Prisma.Decimal(row[key]).toFixed():row[key]]))});
 const candidates=new Map<string,TransactionFileRow[]>();
 const reserved=new Set(rows.filter(row=>row.id).map(row=>row.id));
 visible.forEach((row,i)=>{if(reserved.has(originals[i].id))return;const key=signature({...row,currency:row.currency||originals[i].currency});const bucket=candidates.get(key)??[];bucket.push(originals[i]);candidates.set(key,bucket);});
 const counts=new Map<string,number>();
 for(const row of rows)if(!row.id){const key=signature(row);counts.set(key,(counts.get(key)??0)+1);}
 for(const [key,bucket] of candidates){
  const count=counts.get(key)??0;
  const hidden=new Set(bucket.map(row=>JSON.stringify([row.symbol,row.account,row.scheduledDate,row.amount])));
  if(count>0&&count<bucket.length&&hidden.size>1)throw new Error('These rows match different saved lots or accounts. Review their details before replacing history.');
 }
 return rows.map(row=>{if(row.id)return row;const match=candidates.get(signature(row))?.shift();return match?{...match,row:row.row}:row;});
}
export function transactionExample(locale:'en'|'pt-BR'='en'){
 const pt=locale==='pt-BR',note=(en:string,br:string)=>pt?br:en;
 const blank:TransactionFileRow={row:2,symbol:'',quantity:'',price:'',commission:'0',date:'2026-01-05',currency:'USD',amount:'',notes:'',toCurrency:'',toAmount:'',feeCurrency:'',scheduledDate:'',id:'',account:'',side:'Buy'};
 const rows:TransactionFileRow[]=[],symbols=new Map<string,string>();
 const add=(value:Partial<TransactionFileRow>)=>rows.push({...blank,...value,row:rows.length+2});
 for(const currency of ['USD','BRL','EUR'] as const)add({currency,side:'Deposit',amount:'100000',notes:note('Example funding','Saldo para os exemplos')});
 const securities:[string,'USD'|'EUR'|'BRL',string,string,string,string][]=[
  ['NASDAQ:AAPL','USD','2','200','US stock','Ação dos Estados Unidos'],
  ['B3:PETR4','BRL','10','35','Brazilian stock','Ação brasileira'],
  ['XETRA:SAP','EUR','2','200','European stock','Ação europeia'],
  ['NYSEARCA:VOO','USD','1','500','US equity ETF','ETF de ações dos EUA'],
  ['B3:BOVA11','BRL','2','120','Brazilian ETF','ETF brasileiro'],
  ['XETRA:EUNL','EUR','2','100','UCITS ETF','ETF UCITS europeu'],
  ['NASDAQ:BND','USD','1','70','Bond ETF','ETF de renda fixa'],
  ['XETRA:4GLD','EUR','1','50','Gold ETC','ETC de ouro'],
  ['NYSE:O','USD','2','50','US REIT','REIT dos Estados Unidos'],
  ['B3:HGLG11','BRL','1','150','Brazilian FII','Fundo imobiliário brasileiro'],
  ['CRYPTO:BTCUSD','USD','0.001','100000','Bitcoin','Bitcoin'],
  ['CRYPTO:ETHUSD','USD','0.1','3000','Altcoin','Altcoin'],
  ['CRYPTO:USDCUSD','USD','100','1','Stablecoin','Stablecoin'],
  ['FIXED:CDB Example Bank 110% CDI 2031-12-18','BRL','1','1000','CDB linked to CDI; example terms','CDB pós-fixado; condições de exemplo'],
  ['FIXED:LCI Example Bank 10% 2026-06-05','BRL','1','1000','Fixed-rate LCI; example terms','LCI prefixada; condições de exemplo'],
  ['FIXED:LCA Example Bank IPCA+6% 2031-12-18','BRL','1','1000','Inflation-linked LCA; example terms','LCA IPCA+; condições de exemplo'],
  ['TESOURO:SELIC2031-03-01','BRL','1','1000','Tesouro Selic; confirm the official security','Tesouro Selic; confirme o título oficial'],
  ['TESOURO:PREFIXADO2032-01-01','BRL','1','1000','Tesouro Prefixado','Tesouro Prefixado'],
  ['TESOURO:IPCA2035-05-15','BRL','1','1000','Tesouro IPCA+','Tesouro IPCA+'],
  ['TESOURO:RENDA2049-12-15','BRL','1','1000','Tesouro Renda+','Tesouro Renda+'],
  ['TESOURO:EDUCA2033-12-15','BRL','1','1000','Tesouro Educa+','Tesouro Educa+'],
  ['TESOURO:PREFIXADO-COM-JUROS-SEMESTRAIS2035-01-01','BRL','1','1000','Tesouro Prefixado with coupons','Tesouro Prefixado com juros semestrais'],
  ['TESOURO:IPCA-COM-JUROS-SEMESTRAIS2040-08-15','BRL','1','1000','Tesouro IPCA+ with coupons','Tesouro IPCA+ com juros semestrais'],
  ['BOND:US172967KU42','USD','1','950','Corporate bond; complete the contract','Bond corporativo; confirme o contrato'],
  ['BOND:91282CJW2','USD','1','1000','U.S. Treasury; complete the purchase terms','Treasury dos EUA; confirme as condições'],
  ['BOND:IE00BV8C9B83','EUR','1','1000','Euro government bond','Título público em euro'],
 ];
 for(const [symbol,currency,quantity,price,en,br] of securities){symbols.set(transactionSymbolKey(symbol,currency),symbol);add({symbol,currency,quantity,price,amount:new Prisma.Decimal(quantity).mul(price).toFixed(),notes:note(en,br)});}
 add({symbol:'NASDAQ:AAPL',side:'Split',quantity:'2',price:'1',amount:'0',date:'2026-01-06',notes:note('2 new shares for each old share; total cost is unchanged','2 ações novas por ação anterior; custo total mantido')});
 add({symbol:'NASDAQ:AAPL',side:'Sell',quantity:'1',price:'210',amount:'210',date:'2026-01-06',notes:note('Sale of one previously purchased share','Venda de uma ação comprada acima')});
 add({symbol:'NASDAQ:AAPL',side:'Dividend',amount:'5',date:'2026-01-07',notes:note('Dividend received; example amount','Dividendo recebido; valor de exemplo')});
 const pairs:[TransactionFileRow['currency'],TransactionFileRow['currency'],string,string][]=[['USD','EUR','100','90'],['EUR','USD','90','100'],['USD','BRL','100','550'],['BRL','USD','550','100'],['EUR','BRL','100','600'],['BRL','EUR','600','100']];
 for(const [currency,toCurrency,amount,toAmount] of pairs)add({side:'Conversion',currency,toCurrency,amount,toAmount,commission:'1',feeCurrency:currency,date:'2026-01-08',notes:note('Example amounts, not current exchange rates','Valores ilustrativos, não cotações atuais')});
 add({side:'Taxes and Fees',amount:'2',date:'2026-01-09',notes:note('Cash fee','Taxa paga em caixa')});
 add({side:'Withdrawal',amount:'50',date:'2026-01-09',notes:note('Cash withdrawal','Saque do caixa')});
 add({symbol:'FIXED:LCI Example Bank 10% 2026-06-05',currency:'BRL',side:'Redemption',amount:'1041.23',date:'2026-06-05',notes:note('Illustrative maturity receipt','Recebimento no vencimento; valor ilustrativo')});
 add({symbol:'BOND:US172967KU42',side:'Coupon',amount:'20.63',date:'2026-07-25',notes:note('Coupon on its scheduled payment date','Cupom na data prevista de pagamento')});
 for(const side of ['Pension Employee Already Included','Pension AVC Already Included','Pension Employer Already Included'] as const)add({symbol:'PENSION:Workplace Plan',side,currency:'EUR',quantity:'100',price:'1',amount:'100',notes:note('Already included in the opening balance; do not add twice','Já incluído no saldo inicial; não somar duas vezes')});
 add({symbol:'PENSION:Workplace Plan',side:'Pension Opening Balance',currency:'EUR',quantity:'10000',price:'1',amount:'10000',notes:note('Opening recorded balance, not an annual contribution','Saldo inicial registrado, não é uma contribuição do ano')});
 for(const [side,amount,en,br] of [['Pension Employee','200','Normal employee contribution','Contribuição pessoal normal'],['Pension AVC','50','Additional voluntary contribution','Contribuição voluntária adicional'],['Pension Employer','250','Employer contribution','Contribuição da empresa'],['Pension Valuation','10600','Provider balance: includes contributions and fund result','Saldo do provedor: inclui contribuições e resultado do fundo'],['Pension Fee','5','Fund charge','Taxa do fundo'],['Pension Withdrawal','100','Recorded withdrawal; does not determine retirement eligibility','Saque registrado; não determina o direito à aposentadoria']] as const)add({symbol:'PENSION:Workplace Plan',side,currency:'EUR',quantity:amount,price:'1',amount,date:'2026-01-06',notes:note(en,br)});
 return transactionDownloadCsv(transactionFileCsv(rows),symbols);
}

/** Safe attachment name: portfolio name and date, with no transaction suffix. */
export function transactionDownloadName(name:string,day:string){
 const clean=name.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^A-Za-z0-9 _.-]/g,'_').replace(/^\.+/,'').trim().slice(0,80)||'Portfolio';
 return `${clean}-${day}.csv`;
}

/** Keep computed trade totals consistent when correcting a missing execution field. */
export function updateTransactionFileRow(row:TransactionFileRow,key:keyof TransactionFileRow,value:string):TransactionFileRow{
 if(key==='row')return row;
 const next={...row,[key]:value};
 if(['quantity','price','commission','side'].includes(key)&&['Buy','Sell'].includes(next.side)){
  try{next.amount=compactAmount(next);}catch{next.amount='';}
 }
 return next;
}
