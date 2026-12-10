import { Prisma } from '@/generated/prisma/browser';
import type { InternationalBond } from './international-bond';

export type TreasuryMarket = {
  securityType: 'Bill' | 'Note' | 'Bond' | 'TIPS' | 'FRN';
  inflationBaseCpi?: string;
  indexes?: {date: string; indexRatio?: string; accruedPer100?: string}[];
  couponRate: string;
  datedDate: string;
  firstCouponDate: string | null;
  observations: { date: string; cleanPricePer100: string; through?: string }[];
};
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
/** Treasury month-end coupons stay at month-end (April 30 / October 31, including leap years). */
export function treasuryCouponDate(maturity: string, halfYearsBack: number, monthsPerPeriod = 6) {
  const [year, month, day] = maturity.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 - halfYearsBack * monthsPerPeriod, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const endOfMonth = day === new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), endOfMonth ? last : Math.min(day, last))).toISOString().slice(0, 10);
}
export function treasuryCouponDates(terms: TreasuryMarket, maturity: string) {
  if (terms.securityType === 'Bill') return [];
  if (!terms.firstCouponDate) throw new Error('The official coupon calendar is missing.');
  const dates: string[] = [];
  for (let n = 0; n < 401; n++) {
    const date = treasuryCouponDate(maturity, n, terms.securityType === 'FRN' ? 3 : 6);
    if (date < terms.firstCouponDate) break;
    dates.push(date);
  }
  if (!dates.includes(terms.firstCouponDate) || treasuryCouponDate(terms.firstCouponDate, 1, terms.securityType === 'FRN' ? 3 : 6) !== terms.datedDate) throw new Error('Only verified regular Treasury coupon periods are supported.');
  return dates.reverse();
}
/** Actual/Actual in the coupon period, not corporate-bond 30/360. No future coupon is capitalized. */
export function treasuryAccrued(terms: TreasuryMarket, maturity: string, date: string, face: string) {
  if (date < terms.datedDate) throw new Error('The valuation precedes the Treasury interest start date.');
  if (terms.securityType === 'Bill' || date >= maturity) return new Prisma.Decimal(0);
  const dates = treasuryCouponDates(terms, maturity);
  if (terms.securityType === 'FRN') {
    if (date === terms.datedDate || dates.includes(date)) return new Prisma.Decimal(0);
    return new Prisma.Decimal(treasuryIndex(terms, date).accruedPer100!).mul(face).div(100);
  }
  const next = dates.find(day => day > date);
  if (!next) return new Prisma.Decimal(0);
  const previous = dates.filter(day => day <= date).at(-1) ?? terms.datedDate;
  // Treasury rounds accrued interest per USD 1,000 to five decimals before scaling the holding.
  return new Prisma.Decimal(1000).mul(terms.couponRate).div(200).mul(days(previous, date)).div(days(previous, next)).toDecimalPlaces(5).mul(terms.securityType === 'TIPS' ? treasuryIndex(terms, date).indexRatio! : 1).toDecimalPlaces(5).mul(face).div(1000);
}
export function treasuryDistributionDates(bond: InternationalBond, through: string) {
  if (!bond.treasuryMarket || !bond.maturityDate) return [];
  return treasuryCouponDates(bond.treasuryMarket, bond.maturityDate)
    .filter(date => date > bond.settlementDate && date <= through);
}
/** Economic coupon entitlement, not a broker cash credit or reinvestment. */
export function treasuryCouponAmount(bond: InternationalBond, face: string, date?: string) {
  const terms = bond.treasuryMarket;
  if (terms?.securityType === 'FRN') return new Prisma.Decimal(treasuryIndex(terms, date ?? '').accruedPer100!).mul(face).div(100).toDecimalPlaces(8);
  const ratio = terms?.securityType === 'TIPS' ? treasuryIndex(terms, date ?? '').indexRatio! : 1;
  return new Prisma.Decimal(face).mul(bond.treasuryMarket?.couponRate ?? '0').div(200).mul(ratio).toDecimalPlaces(8);
}
export function treasuryMarketValue(bond: InternationalBond, date: string, face: string) {
  const terms = bond.treasuryMarket;
  if (!terms || !bond.maturityDate) throw new Error('Treasury market terms are missing.');
  if (date < bond.settlementDate) throw new Error('The valuation precedes the purchase.');
  if (date >= bond.maturityDate) { const principal = treasuryPrincipal(terms, bond.maturityDate, face); return {quote:null, clean:principal, accrued:new Prisma.Decimal(0), total:principal}; }
  const quote = terms.observations.filter(point => point.date <= date).sort((a,b) => b.date.localeCompare(a.date))[0];
  if (!quote) throw new Error('No verified Treasury market price is available for this date.');
  const cleanPer100 = terms.securityType === 'TIPS' ? new Prisma.Decimal(quote.cleanPricePer100).mul(treasuryIndex(terms, date).indexRatio!).toDecimalPlaces(6) : new Prisma.Decimal(quote.cleanPricePer100);
  const clean = new Prisma.Decimal(face).mul(cleanPer100).div(100);
  const accrued = treasuryAccrued(terms, bond.maturityDate, date, face);
  return { quote, clean, accrued, total: clean.add(accrued) };
}
export function mergeTreasuryObservation(terms: TreasuryMarket, point: TreasuryMarket['observations'][number]): TreasuryMarket {
  const prior=terms.observations.find(p=>p.date===point.date);
  const through=[prior?.through,point.through].filter((v):v is string=>Boolean(v)).sort().at(-1);
  return { ...terms, observations: [...terms.observations.filter(p => p.date !== point.date), {...point,...(through?{through}:{})}].sort((a,b) => a.date.localeCompare(b.date)) };
}

export function treasuryEntitlements(bond: InternationalBond, movements: {day:string;kind:string;quantity:string}[], through:string) {
  return treasuryDistributionDates(bond, through).flatMap(date=>{
    const held=movements.filter(m=>m.day<date).reduce((sum,m)=>sum.add(new Prisma.Decimal(m.quantity).mul(m.kind==='WITHDRAWAL'?-1:1)),new Prisma.Decimal(0));
    if(held.lte(0))return [];
    return [{date,amountUsd:treasuryCouponAmount(bond,held.toFixed(),date).toFixed()}];
  });
}

/** An old import gap must not disable later, fully observed daily windows forever. */
export function treasuryDailyWindowCovered(points: {day:string}[], days: number) {
  const last=points.at(-1);if(!last||points.length<2)return false;
  const cutoff=new Date(Date.parse(last.day)-days*86400000).toISOString().slice(0,10);
  const base=days===1?points.length-2:points.findLastIndex(p=>p.day<=cutoff&&Date.parse(cutoff)-Date.parse(p.day)<=7*86400000);
  if(base<0)return false;
  return points.slice(base+1).every((p,i)=>{const gap=Date.parse(p.day)-Date.parse(points[base+i].day);return gap>0&&gap<=5*86400000;});
}

/** Never carry an inflation ratio or a variable coupon across a missing effective date. */
export function treasuryIndex(terms: TreasuryMarket, date: string) {
  const point = terms.indexes?.find(p => p.date === date);
  if (!point || (terms.securityType === 'TIPS' ? !point.indexRatio : point.accruedPer100 === undefined)) throw new Error(`Official Treasury index unavailable for ${date}.`);
  return point;
}
export function treasuryPrincipal(terms: TreasuryMarket, maturity: string, face: string) {
  return new Prisma.Decimal(face).mul(terms.securityType === 'TIPS' ? Prisma.Decimal.max(1, treasuryIndex(terms, maturity).indexRatio!) : 1);
}
