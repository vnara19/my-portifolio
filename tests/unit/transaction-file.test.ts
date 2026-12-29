import assert from 'node:assert/strict';
import test from 'node:test';
import {Workbook} from 'exceljs';
import {csvRecords,transactionRows,transactionExample,transactionFileCsv,transactionDownloadCsv,matchDownloadReplacement,fileRowIssue,TRANSACTION_FILE_HEADERS,TRANSACTION_DOWNLOAD_HEADERS,TRANSACTION_FILE_LIMIT} from '@/modules/portfolio/domain/transaction-file';
import {readTransactionFile} from '@/modules/portfolio/presentation/read-transaction-file';

test('the example uses origin-qualified identities and leaves missing listing details for preview',()=>{
 const rows=transactionRows(csvRecords(transactionExample()));assert.equal(rows.length,52);
 assert.equal(new Set(rows.filter(row=>row.symbol.startsWith('PENSION:')).map(row=>row.symbol)).size,1);
 for(const row of rows)if(row.currency)assert.equal(fileRowIssue(row),null,JSON.stringify(row));
 const apple=rows.find(row=>row.symbol==='NASDAQ:AAPL'&&row.side==='Buy')!;assert.equal(apple.currency,'');
 assert.ok(rows.some(row=>row.side==='Conversion'&&row.toCurrency==='EUR'&&row.toAmount==='90'));
 assert.equal(fileRowIssue(transactionRows([['Symbol','Side','Qty','Fill Price','Commission','Closing Time'],['$CASH:USD','Deposit','100','1','0','2024-01-01']])[0]),null);
});
test('RFC CSV preserves quotes, multiline notes and exact numeric strings',()=>{
 const row=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Buy')!;row.notes='A "quoted", multiline\nnote';row.quantity='0.123456789012';row.price='200.12345678';
 const loaded=transactionRows(csvRecords(transactionFileCsv([row])))[0];assert.equal(loaded.quantity,row.quantity);assert.equal(loaded.price,row.price);assert.equal(loaded.notes,row.notes);
 assert.throws(()=>csvRecords('a,"unterminated'),/quotation/);assert.throws(()=>csvRecords('a,"closed"x'),/quotation/);
});
test('invalid dates, unsupported movements and ambiguous conversions remain pending',()=>{
 const row=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Conversion')!;
 assert.match(fileRowIssue({...row,toCurrency:'USD'})!,/different currencies/);
 assert.match(fileRowIssue({...row,date:'2026-02-31'})!,/valid date/);
 assert.match(fileRowIssue({...row,amount:'-10'})!,/non-negative/);
 assert.notEqual(fileRowIssue({...row,side:'Something' as typeof row.side}),null);
 const buy=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Buy')!;assert.notEqual(fileRowIssue({...buy,quantity:''}),null);
});
test('CSV and XLSX parse through the same format, without evaluating formulas',async()=>{
 const source=csvRecords(transactionExample());const book=new Workbook();const sheet=book.addWorksheet('Transactions');source.forEach(row=>sheet.addRow(row));
 const buffer=await book.xlsx.writeBuffer();const rows=await readTransactionFile(new File([new Uint8Array(buffer)],'example.xlsx'));
 assert.deepEqual(rows,transactionRows(source));
 sheet.getCell('A2').value={formula:'1+1',result:2};const formulas=await book.xlsx.writeBuffer();
 await assert.rejects(()=>readTransactionFile(new File([new Uint8Array(formulas)],'formula.xlsx')),/plain values/);
 await assert.rejects(()=>readTransactionFile(new File(['x'],'example.xls')),/Only CSV/);
 await assert.rejects(()=>readTransactionFile(new File([new Uint8Array(TRANSACTION_FILE_LIMIT+1)],'large.csv')),/25 MB/);
 assert.equal(TRANSACTION_FILE_HEADERS.length,15);
});
test('duplicate and unexpected columns are rejected instead of guessed',()=>{
 const records=csvRecords(transactionExample());records[0][1]='Symbol';assert.throws(()=>transactionRows(records),/portfolio example/);
 const other=csvRecords(transactionExample());other[0].push('Unknown');other[1].push('x');assert.throws(()=>transactionRows(other),/unknown columns/);
});

test('downloads and example use exactly seven columns, reusing cash quantity without duplicated currency',()=>{
 const example=transactionRows(csvRecords(transactionExample()));
 const trade={...example.find(row=>row.side==='Buy')!,currency:'USD' as const,id:'investment:private',account:'Main'};
 const cash={...example[0],id:'cash:private'};
 const output=csvRecords(transactionDownloadCsv(transactionFileCsv([trade,cash])));
 assert.deepEqual(output[0],TRANSACTION_DOWNLOAD_HEADERS);
 assert.deepEqual(output[1].slice(0,5),['NASDAQ:AAPL','Buy','2','200','0']);
 assert.deepEqual(output[2].slice(0,5),['$CASH:USD','Deposit','100000','1','0']);
 const parsed=transactionRows(output);assert.equal(parsed[1].symbol,'USD');assert.equal(parsed[1].currency,'USD');
 assert.ok(parsed.every(row=>!row.id&&!row.account));assert.equal(parsed[0].amount,'400');
 assert.doesNotMatch(output.flat().join(' '),/private/);
 assert.deepEqual(csvRecords(transactionDownloadCsv(transactionFileCsv([])))[0],TRANSACTION_DOWNLOAD_HEADERS);
 assert.deepEqual(csvRecords(transactionExample())[0],TRANSACTION_DOWNLOAD_HEADERS);
});
test('seven columns preserve conversion legs and third-currency fees without a computed exchange rate',()=>{
 const conversion=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Conversion')!;
 const output=csvRecords(transactionDownloadCsv(transactionFileCsv([{...conversion,feeCurrency:'BRL',commission:'0.12345678'}])));
 assert.equal(output[0].length,7);
 assert.deepEqual(output[1].slice(0,5),['$CASH:USD>EUR','Conversion','100','90','0.12345678 BRL']);
 const loaded=transactionRows(output)[0];assert.equal(loaded.amount,'100');assert.equal(loaded.toAmount,'90');assert.equal(loaded.feeCurrency,'BRL');assert.equal(loaded.commission,'0.12345678');assert.equal(fileRowIssue(loaded),null);
});
test('Notes contains user text only, including literal text resembling old metadata',()=>{
 const example=transactionRows(csvRecords(transactionExample()));
 const income={...example.find(row=>row.side==='Dividend')!,currency:'USD' as const,scheduledDate:'2026-01-03',account:'Demo Holdings',notes:'User note'};
 const sale={...example.find(row=>row.side==='Sell')!,notes:'',currency:'USD' as const,amount:'205',commission:''};
 const output=csvRecords(transactionDownloadCsv(transactionFileCsv([income,sale])));assert.equal(output[0].length,7);
 assert.equal(output[1][6],'User note');assert.equal(output[2][6],'');assert.doesNotMatch(output.flat().join(' '),/Demo Holdings|scheduledDate|"v":1/);
 const loaded=transactionRows(output);assert.equal(loaded[0].notes,'User note');assert.equal(loaded[0].scheduledDate,'');assert.equal(loaded[0].account,'');
 const literal={...income,notes:'[Portfolio:{"v":1,"account":"Literal user text"}]'};
 assert.equal(transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv([literal]))))[0].notes,literal.notes);
});
test('compact prices calculate trade settlement and retain explicit currency and fee validation',()=>{
 const load=(cells:string[])=>transactionRows([[...TRANSACTION_DOWNLOAD_HEADERS],cells])[0];
 const buy=load(['BTC/USD','Buy','0.00123456','43210.12345678','1.25','2026-01-05','']);
 assert.equal(buy.quantity,'0.00123456');assert.equal(buy.price,'43210.12345678');assert.equal(buy.amount,'54.6');
 assert.equal(load(['AAPL/USD','Sell','2','210','1','2026-01-05','']).amount,'419');
 assert.match(fileRowIssue(load(['AAPL/GBP','Buy','1','200','0','2026-01-05','']))!,/supported currency/);
 assert.match(fileRowIssue(load(['AAPL/USD','Buy','1','200','1 EUR','2026-01-05','']))!,/commission currency/);
 const original=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Buy')!;assert.equal(transactionRows(csvRecords(transactionFileCsv([original])))[0].amount,original.amount);
});
test('replacement matches exact owned rows as a multiset without worksheet identifiers',()=>{
 const source=transactionRows(csvRecords(transactionExample())).slice(0,2).map((row,i)=>({...row,currency:'USD' as const,id:`owned:${i}`,account:i?'Main':''}));
 source.push({...source[1],row:5,id:'owned:duplicate'});
 const downloaded=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv(source)))).map(row=>({...row,currency:row.currency||'USD' as const}));
 const matched=matchDownloadReplacement(downloaded,source);assert.deepEqual(matched.map(row=>row.id),source.map(row=>row.id));
 assert.equal(matchDownloadReplacement([{...downloaded[1],amount:'401'}],source)[0].id,'');
 assert.equal(matchDownloadReplacement([...downloaded,downloaded[1]],source).at(-1)!.id,'');
 assert.deepEqual(matchDownloadReplacement(downloaded,[]),downloaded);
});

test('partial replacement cannot silently choose between indistinguishable accounts',()=>{
 const row={...transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Buy')!,currency:'USD' as const};
 const originals=[{...row,account:'One',id:'one'},{...row,account:'Two',id:'two'}];
 const visible=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv(originals)))).map(row=>({...row,currency:'USD' as const}));
 assert.throws(()=>matchDownloadReplacement(visible.slice(0,1),originals),/different saved lots or accounts/);
 assert.deepEqual(matchDownloadReplacement(visible,originals).map(row=>row.account),['One','Two']);
});

test('the complete example has distinct purchases, every product family and all directed currency conversions',()=>{
 const rows=transactionRows(csvRecords(transactionExample())),buys=rows.filter(row=>row.side==='Buy');
 assert.equal(new Set(buys.map(row=>row.symbol)).size,buys.length,'Purchase examples are not duplicates.');
 for(const prefix of ['NASDAQ:AAPL','B3:PETR4','XETRA:SAP','NYSEARCA:VOO','B3:BOVA11','XETRA:EUNL','NASDAQ:BND','XETRA:4GLD','NYSE:O','B3:HGLG11','CRYPTO:BTCUSD','CRYPTO:ETHUSD','CRYPTO:USDCUSD','FIXED:CDB','FIXED:LCI','FIXED:LCA','TESOURO:SELIC','TESOURO:PREFIXADO','TESOURO:IPCA','TESOURO:RENDA','TESOURO:EDUCA','BOND:'])assert.ok(buys.some(row=>row.symbol.startsWith(prefix)),prefix);
 assert.deepEqual(new Set(rows.filter(row=>row.side==='Conversion').map(row=>`${row.currency}>${row.toCurrency}`)),new Set(['USD>EUR','EUR>USD','USD>BRL','BRL>USD','EUR>BRL','BRL>EUR']));
 assert.deepEqual(new Set(rows.filter(row=>row.side==='Deposit').map(row=>row.currency)),new Set(['USD','EUR','BRL']));
 for(const side of ['Split','Buy','Sell','Deposit','Withdrawal','Taxes and Fees','Conversion','Dividend','Coupon','Redemption'])assert.ok(rows.some(row=>row.side===side),side);
 assert.ok(rows.every(row=>row.notes.length<=128));
});
test('example notes follow the account language while protocol columns remain stable',()=>{
 const en=transactionExample('en'),pt=transactionExample('pt-BR');
 assert.deepEqual(csvRecords(en)[0],csvRecords(pt)[0]);assert.match(pt,/Fundo imobiliário brasileiro/);assert.match(en,/Brazilian FII/);
});
