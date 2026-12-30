import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pensionAgePercent,pensionStatistics,pensionLedger,type IrishPension,type PensionEvent} from '../../src/modules/portfolio/domain/irish-pension';
const id='10000000-0000-4000-8000-000000000001';
const event=(patch:Partial<PensionEvent>={}):PensionEvent=>({id,day:'2026-01-05',kind:'contribution',employee:'250',avc:'100',employer:'300',fee:'0',fx:'6',usdFx:'5',note:'',...patch});
const plan=(events:PensionEvent[]):IrishPension=>({type:'irish-pension',version:1,planId:id,planType:'workplace-unconfirmed',provider:'Example',profiles:[],events});
const profile={year:2026,age:35,earnings:'50000',revision:'a'};
test('all Revenue age thresholds and earnings ceiling',()=>{
 assert.deepEqual([29,30,39,40,49,50,54,55,59,60].map(pensionAgePercent),[15,20,20,25,25,30,30,35,35,40]);
 assert.equal(pensionStatistics([], {...profile,earnings:'200000'}).cap,'23000.00');
});
test('personal plus AVC share one allowance; employer and opening balances do not consume it',()=>{
 const s=pensionStatistics([plan([event(),event({id:'10000000-0000-4000-8000-000000000002',kind:'opening',balance:'50000'})])],profile);
 assert.equal(s.cap,'10000.00');assert.equal(s.personal,'350.00');assert.equal(s.employer,'300.00');assert.equal(s.remaining,'9650.00');assert.equal(s.potential20,'70.00');assert.equal(s.potential40,'140.00');
});
test('copies do not duplicate tax relief and conflicting copied events are rejected',()=>{
 assert.equal(pensionStatistics([plan([event()]),plan([event()])],profile).personal,'350.00');
 assert.throws(()=>pensionStatistics([plan([event()]),plan([event({avc:'200'})])],profile));
});
test('bonus affects income only when annual earnings are explicitly updated',()=>{
 const plans=[plan([event({employee:'0',avc:'2000',employer:'0'})])];
 assert.equal(pensionStatistics(plans,profile).cap,'10000.00');
 assert.equal(pensionStatistics(plans,{...profile,earnings:'52000'}).cap,'10400.00');
});
test('excess, zero earnings and fiscal year boundaries never create extra relief',()=>{
 const plans=[plan([event({avc:'12000'}),event({id:'10000000-0000-4000-8000-000000000003',day:'2027-01-01',avc:'999'})])];
 const s=pensionStatistics(plans,profile);assert.equal(s.excess,'2250.00');assert.equal(s.remaining,'0.00');assert.equal(s.eligible,'10000.00');
 assert.equal(pensionStatistics(plans,{...profile,earnings:'0'}).eligible,'0.00');
});
test('manual valuations change balance without becoming contributions or cash income',()=>{
 const rows=pensionLedger([event({kind:'opening',balance:'1000',day:'2026-01-01'}),event({id:'10000000-0000-4000-8000-000000000002'}),event({id:'10000000-0000-4000-8000-000000000003',kind:'valuation',balance:'1800',day:'2026-01-10'})]);
 assert.equal(rows[1].balance,'1650.00');assert.equal(rows[2].quantity,'150.00');assert.equal(rows[2].amountBrl,'0.00');
 assert.throws(()=>pensionLedger([event(),event()]));
});

test('payroll contributions are external funding, never cash or investment profit',async()=>{
 const {portfolioWithCash}=await import('../../src/modules/portfolio/domain/cash-reporting');
 const points=portfolioWithCash([{day:'2026-01-05',value:1000,flow:1000},{day:'2026-01-06',value:1500,flow:500}],[],'EUR',()=>1,[{id:'pension-a',day:'2026-01-05',currency:'EUR',amount:'1000',external:true,order:0},{id:'pension-b',day:'2026-01-06',currency:'EUR',amount:'500',external:true,order:1}]);
 assert.equal(points[0].value,1000);assert.equal(points[1].inflow,500);assert.equal(points[1].dailyGainUsd,0);assert.equal(points[1].dailyGainPercent,0);
});
test('past contributions already in an opening balance affect relief once without adding NAV',()=>{
 const prior=event({kind:'prior-contribution',day:'2026-01-01'}),opening=event({id:'10000000-0000-4000-8000-000000000004',kind:'opening',balance:'10000',day:'2026-06-01'});
 assert.equal(pensionLedger([opening,prior]).at(-1)?.balance,'10000.00');
 assert.equal(pensionStatistics([plan([opening,prior])],profile).personal,'350.00');
});

test('seven-column pension audit separates contribution sources without hiding metadata in notes',async()=>{
 const {pensionCsvRows}=await import('../../src/modules/portfolio/domain/pension-csv');
 const {csvRecords,transactionRows,fileRowIssue}=await import('../../src/modules/portfolio/domain/transaction-file');
 const text='Symbol,Side,Qty,Fill Price,Commission,Closing Time,Notes\r\n'+pensionCsvRows('Company plan',plan([event({note:'My note'})]));
 const records=csvRecords(text);assert.equal(records.length,4);assert.ok(records.every(row=>row.length===7));assert.equal(records[1][6],'My note');assert.equal(records[2][1],'Pension AVC');assert.equal(records[3][1],'Pension Employer');
 assert.equal(fileRowIssue(transactionRows(records)[0]),null);
});

test('fees, withdrawals and zero valuation preserve the monetary audit trail',async()=>{
 const {pensionPlanSummary}=await import('../../src/modules/portfolio/domain/irish-pension');
 const p=plan([event({id:'open',kind:'opening',balance:'1000'}),event({id:'fund',day:'2026-01-06',fee:'10'}),event({id:'fee',kind:'fee',day:'2026-01-07',amount:'20'}),event({id:'out',kind:'withdrawal',day:'2026-01-08',amount:'100',fee:'5'}),event({id:'value',kind:'valuation',day:'2026-01-09',balance:'1600'})]);
 const summary=pensionPlanSummary(p);assert.equal(summary.balance,'1600.00');assert.equal(summary.contributions,'650.00');assert.equal(summary.withdrawals,'100.00');assert.equal(summary.fees,'35.00');assert.equal(summary.netResult,'50.00');assert.equal(summary.fundResultBeforeRecordedFees,'85.00');
 assert.equal(pensionLedger([...p.events,event({id:'zero',kind:'valuation',day:'2026-01-10',balance:'0'})]).at(-1)?.balance,'0.00');
 assert.throws(()=>pensionLedger([...p.events,event({id:'overdraw',kind:'withdrawal',day:'2026-01-10',amount:'99999'})]),/exceeds/);
});
test('revised and deleted tax records supersede copied versions',()=>{
 const original=event({revision:'1'}),corrected=event({revision:'2',employee:'400'}),deleted=event({revision:'3',deleted:true});
 assert.equal(pensionStatistics([plan([original]),{...plan([original]),taxRecords:[corrected]}],profile).personal,'500.00');
 assert.equal(pensionStatistics([plan([original]),{...plan([original]),taxRecords:[deleted]}],profile).personal,'0.00');
});
test('source records separate personal, AVC and employer fees and retain literal notes',async()=>{
 const {pensionSourceRecords}=await import('../../src/modules/portfolio/application/pension-source-records');
 const rows=pensionSourceRecords(id,plan([event({roleFees:{employee:'5',avc:'2'},note:'Only this note'})]));assert.equal(rows.length,3);assert.equal(rows[0].quantity,'245.00');assert.equal(rows[0].amountBrl,'1500.00');assert.equal(rows[1].fee,'2.00');assert.ok(rows.every(r=>r.note==='Only this note'));assert.equal(new Set(rows.map(r=>r.id)).size,3);
});
test('zero provider balance is a full loss, not an unavailable holding or a split',async()=>{
 const {portfolioGains}=await import('../../src/modules/portfolio/domain/portfolio-gains');
 const result=portfolioGains([{holding:'p',kind:'OPENING',quantity:'1000',amountBrl:'6000',usdRate:'6',transferId:null},{holding:'p',kind:'INCOME',quantity:'-1000',amountBrl:'0',usdRate:'6',transferId:null,balanceAdjustment:true}],[{holding:'p',quantity:'0',valueUsd:0}]);assert.equal(result.totalUsd,-1000);
 const split=portfolioGains([{holding:'p',kind:'OPENING',quantity:'1000',amountBrl:'6000',usdRate:'6',transferId:null},{holding:'p',kind:'INCOME',quantity:'-1000',amountBrl:'0',usdRate:'6',transferId:null}],[{holding:'p',quantity:'0',valueUsd:0}]);assert.equal(split.totalUsd,null);
});
test('pension CSV rejects mixed units, unsupported currency, excess fees and missing names',async()=>{
 const {pensionFileIssue}=await import('../../src/modules/portfolio/domain/pension-file');
 const base={symbol:'PENSION:Workplace',side:'Pension Employee',currency:'EUR',quantity:'100',price:'1',commission:'0'};
 assert.equal(pensionFileIssue(base),null);for(const patch of [{symbol:'PENSION:'},{side:'Buy'},{currency:'USD'},{quantity:'0'},{quantity:'1.234'},{price:'2'},{commission:'101'}])assert.ok(pensionFileIssue({...base,...patch}));
 assert.equal(pensionFileIssue({...base,side:'Pension Valuation',quantity:'0'}),null);
});

test('the last provider update on the same day determines the closing balance',()=>{const entries=[event({id:'open',kind:'opening',balance:'1000',revision:'1'}),event({id:'z',kind:'valuation',balance:'1100',day:'2026-01-06',revision:'2'}),event({id:'a',kind:'valuation',balance:'1200',day:'2026-01-06',revision:'3'})];assert.equal(pensionLedger(entries).at(-1)?.balance,'1200.00');});

test('both localized seven-column examples cover every pension movement with valid EUR amounts',async()=>{
 const {transactionExample,transactionRows,csvRecords,fileRowIssue,TRANSACTION_DOWNLOAD_HEADERS}=await import('@/modules/portfolio/domain/transaction-file');
 const {PENSION_FILE_SIDES}=await import('@/modules/portfolio/domain/pension-file');
 for(const locale of ['en','pt-BR'] as const){
  const records=csvRecords(transactionExample(locale));assert.deepEqual(records[0],TRANSACTION_DOWNLOAD_HEADERS);
  const rows=transactionRows(records).filter(row=>row.symbol.startsWith('PENSION:'));
  assert.deepEqual(new Set(rows.map(row=>row.side)),new Set(PENSION_FILE_SIDES));
  for(const row of rows){assert.equal(row.currency,'EUR');assert.equal(row.price,'1');assert.equal(fileRowIssue(row),null,`${locale}: ${row.side}`);}
 }
});

test('tax estimate uses eligible personal contributions, never employer funding',async()=>{
 const {estimatePensionTaxRelief}=await import('../../src/modules/portfolio/domain/pension-tax-estimate');
 const contribution=event({employee:'2499.96',avc:'2100',employer:'3000'});
 const summary=pensionStatistics([plan([contribution])],{...profile,earnings:'52000'});
 assert.equal(summary.personal,'4599.96');
 assert.equal(summary.eligible,'4599.96');
 assert.equal(summary.cap,'10400.00');
 assert.equal(estimatePensionTaxRelief('52000',summary.eligible,2027)?.amount,'1839.98');
 const employerOnly=pensionStatistics([plan([event({employee:'0',avc:'0',employer:'6000'})])],profile);
 assert.equal(estimatePensionTaxRelief(profile.earnings,employerOnly.eligible,2027)?.amount,'0.00');
 const capped=pensionStatistics([plan([event({employee:'12000',avc:'3000',employer:'5000'})])],profile);
 assert.equal(capped.eligible,'10000.00');
 assert.equal(estimatePensionTaxRelief(profile.earnings,capped.eligible,2027)?.amount,'2700.00');
});
test('monthly-sized contributions distinguish the standard, higher and crossing tax bands',async()=>{
 const {estimatePensionTaxRelief}=await import('../../src/modules/portfolio/domain/pension-tax-estimate');
 assert.equal(estimatePensionTaxRelief('40000','5400',2027)?.amount,'1080.00','450 per month at 20% saves 90 per month.');
 assert.equal(estimatePensionTaxRelief('40000','6000',2027)?.amount,'1200.00','500 per month at 20% saves 100 per month.');
 assert.equal(estimatePensionTaxRelief('60000','6000',2027)?.amount,'2400.00','500 per month at 40% saves 200 per month.');
 assert.equal(estimatePensionTaxRelief('50000','6000',2027)?.amount,'1900.00','3500 at 40% plus 2500 at 20%.');
});
