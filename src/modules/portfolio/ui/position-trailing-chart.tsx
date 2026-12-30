"use client";
import {useSmallScreen} from "./use-small-screen";
import {formatChartAxis,formatChartDay} from '../presentation/chart-date';
import { useIntlLocale } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { Area,ComposedChart,Line,ResponsiveContainer,Tooltip,XAxis,YAxis } from 'recharts';
import type { TrailingPositionPoint } from '../domain/position-trailing-history';
import { usePositionMoney } from './position-money-context';
import { useTouchTooltip } from './use-touch-tooltip';
export function PositionTrailingChart({points}:{points:TrailingPositionPoint[]}){
 const intl = useIntlLocale();
 const mobile=useSmallScreen();

 const tr = useT();

 const {formatBrl,formatAxis}=usePositionMoney(),touch=useTouchTooltip();
 const span=points.length?Date.parse(points.at(-1)!.day)-Date.parse(points[0].day):0,date=(day:string)=>formatChartAxis(Date.parse(day),intl,span);
 if(!points.length||points.some(point=>point.value===null))return <div role="status" className="flex h-[300px] items-center justify-center px-6 text-center text-sm text-muted-foreground">{tr("Not enough daily history for this period.")}</div>;
 return <div className="h-[300px] w-full" {...touch.containerProps}><ResponsiveContainer width="100%" height="100%"><ComposedChart data={points} margin={{top:8,right:mobile?0:4,bottom:0,left:mobile?0:4}}><defs><linearGradient id="trailing-position-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.26}/><stop offset="100%" stopColor="var(--primary)" stopOpacity={0}/></linearGradient></defs><XAxis dataKey="day" tickFormatter={date} minTickGap={30} tick={{fontSize:mobile?9:10}} axisLine={false} tickLine={false}/><YAxis width={mobile?38:62} tickCount={10} tickFormatter={value=>mobile?formatAxis(value):formatBrl(value,{compact:true})} tick={{fontSize:mobile?9:10}} axisLine={false} tickLine={false}/><Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="rounded-xl border border-border bg-card/95 p-3 text-xs shadow-lg"><p className="mb-1 text-muted-foreground">{formatChartDay(String(label),intl)}</p>{payload.map(point=><p key={String(point.dataKey)}>{point.name}: {typeof point.value==='number' ? formatBrl(point.value) : '—'}</p>)}</div>}/><Area dataKey="value" name={tr("Position value")} type="linear" stroke="var(--primary)" strokeWidth={2} fill="url(#trailing-position-fill)" dot={false} connectNulls={false} isAnimationActive={false}/><Line dataKey="invested" name={tr("Invested amount")} type="stepAfter" stroke="var(--muted-foreground)" strokeDasharray="5 4" dot={false} connectNulls={false} isAnimationActive={false}/></ComposedChart></ResponsiveContainer></div>;
}
