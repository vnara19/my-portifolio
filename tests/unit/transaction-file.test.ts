import assert from 'node:assert/strict';
import test from 'node:test';
import {Workbook} from 'exceljs';
import {csvRecords,transactionRows,transactionExample,transactionFileCsv,transactionDownloadCsv,matchDownloadReplacement,fileRowIssue,TRANSACTION_FILE_HEADERS,TRANSACTION_FILE_LIMIT} from '@/modules/portfolio/domain/transaction-file';
import {readTransactionFile} from '@/modules/portfolio/presentation/read-transaction-file';

test('the example is our explicit-currency model and every movement validates',()=>{
 const rows=transactionRows(csvRecords(transactionExample()));assert.equal(rows.length,12);
 for(const row of rows)assert.equal(fileRowIssue(row),null,JSON.stringify(row));
 assert.ok(rows.some(row=>row.side==='Conversion'&&row.toCurrency==='EUR'&&row.toAmount==='90'));
 assert.throws(()=>transactionRows([['Symbol','Side','Qty','Fill Price','Commission','Closing Time'],['AAPL','Buy','1','100','0','2024-01-01']]),/portfolio example/);
});
test('RFC CSV preserves quotes, multiline notes and exact numeric strings',()=>{
 const row=transactionRows(csvRecords(transactionExample()))[1];row.notes='A "quoted", multiline\nnote';row.quantity='0.123456789012';row.price='200.12345678';
 const loaded=transactionRows(csvRecords(transactionFileCsv([row])))[0];assert.equal(loaded.quantity,row.quantity);assert.equal(loaded.price,row.price);assert.equal(loaded.notes,row.notes);
 assert.throws(()=>csvRecords('a,"unterminated'),/quotation/);assert.throws(()=>csvRecords('a,"closed"x'),/quotation/);
});
test('invalid dates, unsupported movements and ambiguous conversions remain pending',()=>{
 const row=transactionRows(csvRecords(transactionExample())).find(row=>row.side==='Conversion')!;
 assert.match(fileRowIssue({...row,toCurrency:'USD'})!,/different currencies/);
 assert.match(fileRowIssue({...row,date:'2026-02-31'})!,/valid date/);
 assert.match(fileRowIssue({...row,amount:'-10'})!,/non-negative/);
 assert.notEqual(fileRowIssue({...row,side:'Something' as typeof row.side}),null);
 const buy=transactionRows(csvRecords(transactionExample()))[1];assert.notEqual(fileRowIssue({...buy,quantity:''}),null);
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

test('downloads omit database IDs and irrelevant columns, with cash currency shown once',()=>{
 const example=transactionRows(csvRecords(transactionExample()));
 const trade={...example[1],id:'investment:private',account:'Main'};
 const cash={...example[0],id:'cash:private'};
 const output=csvRecords(transactionDownloadCsv(transactionFileCsv([trade,cash])));
 assert.deepEqual(output[0],TRANSACTION_FILE_HEADERS.slice(0,9));
 assert.equal(output[2][0],'CASH:USD');assert.equal(output[2][6],'');
 const parsed=transactionRows(output);assert.equal(parsed[1].symbol,'USD');assert.equal(parsed[1].currency,'USD');
 assert.ok(parsed.every(row=>!row.id&&!row.account));assert.equal(parsed[0].amount,'400');
 assert.doesNotMatch(output.flat().join(' '),/private/);
 const empty=csvRecords(transactionDownloadCsv(transactionFileCsv([])));assert.deepEqual(empty[0],TRANSACTION_FILE_HEADERS.slice(0,9));
});
test('download retains exact conversion legs, different payment dates and named accounts only when needed',()=>{
 const example=transactionRows(csvRecords(transactionExample()));
 const conversion=example.find(row=>row.side==='Conversion')!;
 const income={...example.find(row=>row.side==='Dividend')!,scheduledDate:'2026-01-03',account:'Brokerage'};
 const source=[conversion,income];const output=csvRecords(transactionDownloadCsv(transactionFileCsv(source)));
 assert.deepEqual(output[0],[...TRANSACTION_FILE_HEADERS.slice(0,9),'To Currency','To Amount','Fee Currency','Scheduled Date','Account']);
 const loaded=transactionRows(output);assert.equal(loaded[0].toAmount,'90');assert.equal(loaded[0].feeCurrency,'USD');assert.equal(loaded[1].scheduledDate,'2026-01-03');assert.equal(loaded[1].account,'Brokerage');
 const ordinary=csvRecords(transactionDownloadCsv(transactionFileCsv([{...income,scheduledDate:income.date,account:'Main'}])));
 assert.deepEqual(ordinary[0],TRANSACTION_FILE_HEADERS.slice(0,9));
 const conflict=csvRecords(transactionDownloadCsv(transactionFileCsv([conversion])));conflict[1][6]='BRL';assert.throws(()=>transactionRows(conflict),/must match/);
});
test('replacement matches exact owned rows as a multiset without worksheet identifiers',()=>{
 const source=transactionRows(csvRecords(transactionExample())).slice(0,2).map((row,i)=>({...row,id:`owned:${i}`,account:i?'Main':''}));
 source.push({...source[1],row:5,id:'owned:duplicate'});
 const downloaded=transactionRows(csvRecords(transactionDownloadCsv(transactionFileCsv(source))));
 const matched=matchDownloadReplacement(downloaded,source);assert.deepEqual(matched.map(row=>row.id),source.map(row=>row.id));
 assert.equal(matchDownloadReplacement([{...downloaded[1],amount:'401'}],source)[0].id,'');
 assert.equal(matchDownloadReplacement([...downloaded,downloaded[1]],source).at(-1)!.id,'');
 assert.deepEqual(matchDownloadReplacement(downloaded,[]),downloaded);
});
