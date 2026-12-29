import {z} from 'zod';
import {Prisma} from '@/generated/prisma/browser';
export const pensionMoney=z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
export const pensionRoles=['employee','avc','employer'] as const;
export type PensionRole=typeof pensionRoles[number];
export const pensionProfileSchema=z.object({year:z.number().int().min(2026).max(2100),age:z.number().int().min(16).max(100),earnings:pensionMoney,revision:z.string()});
export const pensionEventSchema=z.object({
 id:z.string().uuid(),day,kind:z.enum(['opening','contribution','prior-contribution','valuation','withdrawal','fee']),
 employee:pensionMoney.default('0'),avc:pensionMoney.default('0'),employer:pensionMoney.default('0'),balance:pensionMoney.optional(),amount:pensionMoney.optional(),fee:pensionMoney.default('0'),
 roleFees:z.object({employee:pensionMoney.optional(),avc:pensionMoney.optional(),employer:pensionMoney.optional()}).optional(),
 bonusAdded:pensionMoney.optional(),revision:z.string().optional(),deleted:z.boolean().optional(),fxDay:day.optional(),usdFxDay:day.optional(),
 fx:z.string().regex(/^\d+(?:\.\d{1,8})?$/),usdFx:z.string().regex(/^\d+(?:\.\d{1,8})?$/),note:z.string().max(500).default(''),
});
export const pensionDetailsSchema=z.object({provider:z.string().trim().min(1).max(120),planType:z.enum(['workplace-unconfirmed','occupational-dc','prsa','prsa-avc']),age:z.number().int().min(16).max(100).optional(),earnings:pensionMoney.optional(),retirementAge:z.number().int().min(50).max(75).nullable().optional()});
export const irishPensionSchema=z.object({type:z.literal('irish-pension'),version:z.literal(1),planId:z.string().uuid(),settingsRevision:z.string().optional(),provider:z.string().trim().min(1).max(120),planType:pensionDetailsSchema.shape.planType,retirementAge:z.number().int().min(50).max(75).nullable().optional(),profiles:z.array(pensionProfileSchema),events:z.array(pensionEventSchema),taxRecords:z.array(pensionEventSchema).optional()});
export type IrishPension=z.infer<typeof irishPensionSchema>;
export type PensionEvent=z.infer<typeof pensionEventSchema>;
export type PensionProfile=z.infer<typeof pensionProfileSchema>;
export function readIrishPension(value:unknown):IrishPension|null{const result=irishPensionSchema.safeParse(value);return result.success?result.data:null;}
export function pensionAgePercent(age:number){return age<30?15:age<40?20:age<50?25:age<55?30:age<60?35:40;}
export function pensionParts(event:PensionEvent){
 const active=pensionRoles.filter(role=>new Prisma.Decimal(event[role]).gt(0)),first=active[0];
 return active.map(role=>{const amount=new Prisma.Decimal(event[role]),fee=new Prisma.Decimal(event.roleFees?.[role]??(role===first?event.fee??'0':'0'));if(fee.gt(amount))throw Error('The pension fee cannot exceed the contribution.');return {role,amount:amount.toFixed(2),fee:fee.toFixed(2),net:amount.minus(fee).toFixed(2)};});
}
/** Copied source IDs share one fiscal record; newer corrections/tombstones take precedence. */
export function pensionStatistics(plans:IrishPension[],profile:PensionProfile){
 const events=new Map<string,PensionEvent>();
 for(const plan of plans)for(const event of [...plan.events,...plan.taxRecords??[]]){
  const previous=events.get(event.id),revision=event.revision??'',old=previous?.revision??'';
  if(previous&&revision===old&&JSON.stringify(previous)!==JSON.stringify(event))throw Error('Conflicting pension copies. Review the original contribution.');
  if(!previous||revision>old)events.set(event.id,event);
 }
 const contributions=[...events.values()].filter(e=>!e.deleted&&Number(e.day.slice(0,4))===profile.year&&['contribution','prior-contribution'].includes(e.kind));
 const sum=(key:PensionRole)=>contributions.reduce((n,e)=>n.plus(e[key]),new Prisma.Decimal(0));
 const employee=sum('employee'),avc=sum('avc'),employer=sum('employer'),personal=employee.plus(avc);
 const cap=Prisma.Decimal.min(profile.earnings,115000).mul(pensionAgePercent(profile.age)).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_DOWN);
 const eligible=Prisma.Decimal.min(personal,cap),remaining=Prisma.Decimal.max(cap.minus(personal),0),excess=Prisma.Decimal.max(personal.minus(cap),0);
 return {employee:employee.toFixed(2),avc:avc.toFixed(2),employer:employer.toFixed(2),personal:personal.toFixed(2),total:personal.plus(employer).toFixed(2),cap:cap.toFixed(2),remaining:remaining.toFixed(2),excess:excess.toFixed(2),eligible:eligible.toFixed(2),potential20:eligible.mul('.2').toFixed(2),potential40:eligible.mul('.4').toFixed(2),percent:pensionAgePercent(profile.age),usedPercent:cap.gt(0)?Prisma.Decimal.min(personal.div(cap).mul(100),100).toNumber():0};
}
/** Native EUR audit trail. Valuations never become contributions or external cash flows. */
export function pensionLedger(events:PensionEvent[]){
 let balance=new Prisma.Decimal(0),hasFunding=false;const seen=new Set<string>();
 const order=['opening','contribution','prior-contribution','withdrawal','fee','valuation'];
 return events.filter(e=>!e.deleted).sort((a,b)=>a.day.localeCompare(b.day)||order.indexOf(a.kind)-order.indexOf(b.kind)||(a.revision??'').localeCompare(b.revision??'')||a.id.localeCompare(b.id)).map(event=>{
  if(seen.has(event.id))throw Error('Duplicate pension event.');seen.add(event.id);
  if(new Prisma.Decimal(event.fx).lte(0)||new Prisma.Decimal(event.usdFx).lte(0))throw Error('A dated exchange rate is required.');
  const parts=['contribution','prior-contribution'].includes(event.kind)?pensionParts(event):[],gross=parts.reduce((sum,p)=>sum.plus(p.amount),new Prisma.Decimal(0)),fees=parts.reduce((sum,p)=>sum.plus(p.fee),new Prisma.Decimal(0));
  if(['contribution','prior-contribution'].includes(event.kind)&&gross.lte(0))throw Error('Enter at least one contribution.');
  if(['opening','valuation'].includes(event.kind)&&event.balance===undefined)throw Error('Enter the provider balance.');
  const before=balance,amount=new Prisma.Decimal(event.amount??'0'),fee=new Prisma.Decimal(event.fee??'0');
  if(event.kind==='contribution')balance=balance.plus(gross).minus(fees);
  if(event.kind==='opening'||event.kind==='valuation')balance=new Prisma.Decimal(event.balance!);
  if(event.kind==='withdrawal'||event.kind==='fee'){if(amount.lte(0))throw Error('Enter a positive pension amount.');balance=balance.minus(amount).minus(event.kind==='withdrawal'?fee:0);}
  if(balance.lt(0))throw Error('The pension withdrawal or fee exceeds the recorded balance.');
  if(event.kind==='opening'&&hasFunding)throw Error('The opening balance must precede contributions and valuations.');
  if(event.kind!=='prior-contribution')hasFunding=true;
  const funded=event.kind==='opening'?balance:event.kind==='contribution'?gross:event.kind==='withdrawal'?amount:new Prisma.Decimal(0);
  return {event,balance:balance.toFixed(2),quantity:balance.minus(before).toFixed(2),amountBrl:funded.mul(event.fx).toFixed(2)};
 });
}
export function pensionPlanSummary(plan:IrishPension){
 const ledger=pensionLedger(plan.events),opening=ledger.find(e=>e.event.kind==='opening')?.event.balance??'0';
 let contributions=new Prisma.Decimal(0),withdrawals=new Prisma.Decimal(0),fees=new Prisma.Decimal(0);
 for(const {event} of ledger){if(event.kind==='contribution')for(const p of pensionParts(event)){contributions=contributions.plus(p.amount);fees=fees.plus(p.fee);}if(event.kind==='withdrawal'){withdrawals=withdrawals.plus(event.amount??0);fees=fees.plus(event.fee??0);}if(event.kind==='fee')fees=fees.plus(event.amount??0);if(event.kind==='valuation')fees=fees.plus(event.fee??0);}
 const balance=ledger.at(-1)?.balance??'0',netResult=new Prisma.Decimal(balance).minus(opening).minus(contributions).plus(withdrawals);
 return {balance,opening,contributions:contributions.toFixed(2),withdrawals:withdrawals.toFixed(2),fees:fees.toFixed(2),netResult:netResult.toFixed(2),fundResultBeforeRecordedFees:netResult.plus(fees).toFixed(2),asOf:ledger.at(-1)?.event.day??null};
}

/** An unfunded new plan is visible; a previously funded zero-balance plan is closed. */
export function isUnfundedPension(plan:IrishPension){return !plan.events.some(e=>!e.deleted&&(e.kind==='opening'&&Number(e.balance)>0||e.kind==='contribution'&&[e.employee,e.avc,e.employer].some(v=>Number(v)>0)));}
