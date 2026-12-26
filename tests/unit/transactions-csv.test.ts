import assert from 'node:assert/strict';
import test from 'node:test';
import {transactionsCsv,type TransactionExport} from '../../src/modules/portfolio/domain/transactions-csv';
const row:TransactionExport={kind:'CONTRIBUTION',occurredOn:new Date('2024-06-07'),quantity:'2',unitPriceBrl:'50',amountBrl:'105',note:'Purchase: 2 × EUR 10; commission EUR 1; FX 5 BRL/EUR. Imported execution 2024-06-07 14:30:00;',transferId:null,asset:{name:'Example',ticker:'ETF',quoteSymbol:'ETF.DE',baseCurrency:'EUR',assetType:'eu-market'},account:'Main'};
test('transaction CSV retains original fills, fees and time instead of using current FX',()=>{
 const csv=transactionsCsv([row],[{day:'2024-06-07',currency:'EUR',rate:'9'}]);
 assert.ok(csv.includes('"Symbol","Side","Qty","Fill Price","Commission","Closing Time"'));
 assert.ok(csv.includes('"ETF.DE","Buy","2","10","1","2024-06-07 14:30:00","EUR","21"'));
});
test('sales, cash, income and transfers keep their distinct meaning; automatic summaries are excluded',()=>{
 const sale={...row,kind:'WITHDRAWAL',amountBrl:'95',note:'Sale: 2 × EUR 10; commission EUR 1; FX 5 BRL/EUR.'};
 assert.ok(transactionsCsv([sale],[]).includes('"Sell","2","10","1","2024-06-07","EUR","19"'));
 const cash={...row,note:null,asset:{...row.asset,baseCurrency:'BRL',assetType:'brl-cash'}};
 assert.ok(transactionsCsv([cash],[]).includes('"Deposit","2","","","2024-06-07","BRL","105"'));
 assert.ok(transactionsCsv([{...cash,kind:'INCOME',quantity:'0'}],[]).includes('"Income","0"'));
 assert.ok(transactionsCsv([{...cash,transferId:'internal'}],[]).includes('"Transfer In"'));
 assert.equal(transactionsCsv([{...cash,note:'Automatic accrual through 2024-06-07'}],[]).split('\r\n').length,2);
});
test('missing historical FX blocks an incomplete export and unknown commissions stay blank',()=>{
 assert.throws(()=>transactionsCsv([{...row,note:null}],[]),/Missing historical/);
 const csv=transactionsCsv([{...row,note:null}],[{day:'2024-06-06',currency:'EUR',rate:'5'}]);
 assert.ok(csv.includes('"2","10","","2024-06-07","EUR"'));
});


test('net proceeds and modeled maturity are exported without inventing a sale execution',()=>{
 const raw={...row,kind:'WITHDRAWAL',note:'Net withdrawal: BRL 90; remaining value recorded separately.',asset:{...row.asset,baseCurrency:'BRL'}};
 assert.ok(transactionsCsv([raw],[]).includes('"Sell","2","50","","2024-06-07","BRL","90"'));
 assert.ok(transactionsCsv([{...raw,note:'Maturity exit at recorded value; no cash balance or tax settlement'}],[]).includes('"Automatic Maturity"'));
 assert.ok(transactionsCsv([{...raw,kind:'INCOME',quantity:'1',note:null}],[]).includes('"Capitalized Income"'));
});

test('export includes notes, stable identifiers and account context without changing original fills',()=>{
 const lines=transactionsCsv([{...row,id:'owned',note:row.note+' User note (encoded): Keep%20this%20note'}],[]).replace(/^\uFEFF/,'').split('\r\n');
 assert.match(lines[0],/"Notes","To Currency","To Amount","Fee Currency","Scheduled Date","Transaction ID","Account"$/);
 assert.match(lines[1],/"Keep this note","","","","","investment:owned","Main"$/);
 assert.match(lines[1],/^"ETF.DE","Buy","2","10","1"/);
});
test('cash funding and currency exchanges retain native amounts without fictitious security fills',()=>{
 const csv=transactionsCsv([],[],[{date:'2026-12-10',currency:'USD',side:'Deposit',amount:'522.35'},{date:'2026-12-11',currency:'USD',side:'Exchange Out',amount:'-100'},{date:'2026-12-11',currency:'BRL',side:'Exchange In',amount:'500'}]);
 assert.ok(csv.includes('"USD","Deposit","","","","2026-12-10","USD","522.35"'));
 assert.ok(csv.includes('"USD","Exchange Out","","","","2026-12-11","USD","100"'));
 assert.ok(csv.includes('"BRL","Exchange In","","","","2026-12-11","BRL","500"'));
 assert.equal(csv.split('\r\n').filter(Boolean).length,4);
});

test('dividend export uses the actual receipt currency rather than the security listing currency',()=>{
 const income={...row,kind:'INCOME',quantity:'0',unitPriceBrl:null,amountBrl:'80',note:'Dividend: EUR 10; Confirmed receipt for 2024-06-07; FX 8 BRL/EUR.',asset:{...row.asset,baseCurrency:'USD',assetType:'us-stock'}};
 const csv=transactionsCsv([income],[{day:'2024-06-07',currency:'EUR',rate:'9'}]);
 assert.ok(csv.includes('"Dividend",""'));
 assert.ok(csv.includes('"EUR","10"'));
});

test('cash taxes and fees retain their distinct expense type and native amount',()=>{
 const csv=transactionsCsv([],[],[{date:'2026-01-02',currency:'USD',side:'Taxes and Fees',amount:'-5'}]);
 assert.ok(csv.includes('"USD","Taxes and Fees","","","","2026-01-02","USD","5"'));
});

test('bond and bank-debt export prices use security units instead of stored face or principal units',()=>{
 const bond={...row,securityQuantity:'2',quantity:'2000',unitPriceBrl:null,amountBrl:'9500',note:'Bond acquisition: EUR 1900 total paid including accrued interest and fees; FX 5 BRL/EUR.',asset:{...row.asset,assetType:'international-bond'}};
 assert.match(transactionsCsv([bond],[]),/"Buy","2","950",""/);
 const fixed={...row,securityQuantity:'3',quantity:'300',unitPriceBrl:null,amountBrl:'300',note:null,asset:{...row.asset,baseCurrency:'BRL',assetType:'fixed-income'}};
 assert.match(transactionsCsv([fixed],[]),/"Buy","3","100",""/);
});

test('generated purchase descriptions never become user Notes; actual user notes remain intact',()=>{
 const internal={...row,asset:{...row.asset,baseCurrency:'BRL',assetType:'fixed-income'},note:'Fixed-income purchase: BRL 1001; quantity 1.'};
 const records=(csv:string)=>csv.replace(/^\uFEFF/,'').split('\r\n');
 assert.match(records(transactionsCsv([internal],[]))[1],/,"","","","","","","Main"$/);
 assert.match(transactionsCsv([{...internal,note:internal.note+' User note (encoded): Actual%20note'}],[]),/"Actual note"/);
});
