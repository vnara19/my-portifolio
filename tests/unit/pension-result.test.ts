import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pensionResult} from '@/modules/portfolio/domain/pension-result';
import {isUnfundedPension} from '@/modules/portfolio/domain/irish-pension';
import type {IrishPension,PensionEvent} from '@/modules/portfolio/domain/irish-pension';
const event=(id:string,day:string,kind:PensionEvent['kind'],patch:Partial<PensionEvent>={}):PensionEvent=>({id,day,kind,employee:'0',avc:'0',employer:'0',fee:'0',fx:'6',usdFx:'5',note:'',...patch});
const plan:IrishPension={type:'irish-pension',version:1,planId:'plan',provider:'Example',planType:'prsa',profiles:[],events:[event('opening','2026-01-01','opening',{balance:'1000'}),event('contribution','2026-01-05','contribution',{employee:'100',employer:'100',fx:'7'}),event('withdrawal','2026-01-10','withdrawal',{amount:'50',fee:'5',fx:'6.5'}),event('valuation','2026-01-31','valuation',{balance:'1300'}),event('future','2026-02-01','contribution',{avc:'500'})]};
test('provider result in EUR excludes personal/employer funding and future entries',()=>{const r=pensionResult(plan,'2026-01-31','EUR','1')!;assert.equal(r.balance,'1300.00');assert.equal(r.nativeResult,'150.00');assert.equal(r.investment,'150.00');assert.equal(r.fx,'0.00');assert.equal(r.total,'150.00');});
test('reported pension result reconciles investment and dated currency impact including withdrawals',()=>{const r=pensionResult(plan,'2026-01-31','USD','1.5')!;assert.equal(r.investment,'225.00');assert.equal(r.fx,'310.00');assert.equal(r.total,'535.00');assert.equal(Number(r.total),1300*1.5-(1000*1.2+200*1.4-50*1.3));});
test('no valuation is treated as a contribution or an assumed fund quote',()=>{const r=pensionResult({...plan,events:plan.events.slice(0,3)},'2026-01-31','EUR','1')!;assert.equal(r.nativeResult,'-5.00');assert.equal(r.total,'-5.00');assert.equal(pensionResult(plan,'2026-01-31','USD',null),null);});

test('new unfunded plans remain visible without treating an exhausted funded plan as new',()=>{assert.equal(isUnfundedPension({...plan,events:[event('new','2026-01-01','opening',{balance:'0'})]}),true);assert.equal(isUnfundedPension(plan),false);assert.equal(isUnfundedPension({...plan,events:[...plan.events,event('close','2026-12-01','valuation',{balance:'0'})]}),false);});
