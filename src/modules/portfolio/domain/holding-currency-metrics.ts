import { type TwrObservation } from './time-weighted-return';
import { xirr } from './overview-performance-metrics';
import type { PortfolioGains } from './portfolio-gains';

export type PositionCurrency = 'USD' | 'native';
export type PositionMoneyMetrics = {
 commission?:number|null; totalDividends?:number|null;
 priceGain?:number|null; fxGain?:number|null;
 currency: 'USD' | 'EUR' | 'BRL'; value: number | null; last: number | null;
 invested: number | null; average: number | null; unrealized: number | null;
 unrealizedPercent: number | null; totalGain: number | null; totalPercent: number | null;
 daily: number | null; dailyBase?: number | null; dailyPercent: number | null; dailyDate?: string; annualized: number | null;
};
export type HoldingFlow = { day: string; kind: string; quantity: number; amount: number | null };

/** Cash distributions are outflows for TWR, not losses; capitalized income is not external funding. */
export function holdingObservationFlows(day: string, flows: HoldingFlow[]) {
 const entries = flows.filter(flow => flow.day === day &&
  (['OPENING', 'CONTRIBUTION', 'WITHDRAWAL'].includes(flow.kind) || flow.kind === 'INCOME' && flow.quantity === 0));
 if (entries.some(flow => flow.amount === null || !Number.isFinite(flow.amount))) return {flow:null,inflow:null,outflow:null};
 const inflow = entries.filter(flow => ['OPENING','CONTRIBUTION'].includes(flow.kind)).reduce((sum,flow)=>sum+flow.amount!,0);
 const outflow = entries.filter(flow => ['WITHDRAWAL','INCOME'].includes(flow.kind)).reduce((sum,flow)=>sum+flow.amount!,0);
 return {flow:inflow-outflow,inflow,outflow};
}

/** Both value and percent use the same currency, dated cash flows and average-cost basis. */
export function holdingCurrencyMetrics(input: {
 currency: PositionMoneyMetrics['currency']; value: number | null; last: number | null;
 units: number | null; cost?: number; funded?: number; gains?: PortfolioGains; observations: TwrObservation[];
 flows: HoldingFlow[]; asOf: string; complete: boolean; dailyObservations?: TwrObservation[];
}): PositionMoneyMetrics {
 const {currency,value,last,units,gains,observations,flows,asOf,complete} = input;
 const unrealized = gains?.unrealizedUsd ?? null;
 const invested = input.cost ?? (value !== null && unrealized !== null ? value-unrealized : null);
 const dailySeries=input.dailyObservations??observations;
 const before = dailySeries.at(-2), after = dailySeries.at(-1);
 const inflow = after?.inflow === undefined ? Math.max(after?.flow??0,0) : after.inflow;
 const outflow = after?.outflow === undefined ? Math.max(-(after?.flow??0),0) : after.outflow;
 const dailyBase = before?.value != null && after?.flow != null && inflow != null ? before.value+inflow : null;
 const rawDaily = complete && dailyBase !== null && after?.value != null && outflow != null
  ? after.value+outflow-dailyBase : null;
 const daily=rawDaily!==null&&Math.abs(rawDaily)<0.005?0:rawDaily;
 const purchases=flows.filter(flow=>['OPENING','CONTRIBUTION'].includes(flow.kind));
 const funded=input.funded??(purchases.every(flow=>flow.amount!==null)?purchases.reduce((sum,flow)=>sum+flow.amount!,0):null);
 const annualFlows = flows.filter(flow => ['OPENING','CONTRIBUTION','WITHDRAWAL'].includes(flow.kind) || flow.kind === 'INCOME' && flow.quantity===0);
 return {currency,value,last,invested,average:invested!==null&&units!==null&&units>0?invested/units:null,
  unrealized,unrealizedPercent:gains?.unrealizedPercent??null,totalGain:gains?.totalUsd??null,
  totalPercent:gains?.totalUsd!=null&&funded!==null&&funded>0?gains.totalUsd/funded*100:null,
  daily,dailyBase:complete?dailyBase:null,dailyPercent:daily!==null&&dailyBase!==null&&dailyBase>0?daily/dailyBase*100:null,dailyDate:after?.day,
  annualized:complete&&unrealized!==null&&value!==null&&annualFlows.length&&annualFlows.every(flow=>flow.amount!==null)
   ? xirr([...annualFlows.map(flow=>({day:flow.day,amount:['WITHDRAWAL','INCOME'].includes(flow.kind)?flow.amount!:-flow.amount!})),{day:asOf,amount:value}]) : null};
}
