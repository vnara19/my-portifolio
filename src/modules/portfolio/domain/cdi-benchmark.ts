import { Prisma } from "@/generated/prisma/client";
import type { BenchmarkPoint } from "@/modules/quotes/application/sp500-benchmark";
/** DI close on day n incorporates the published overnight fixing from the previous session. */
export function compoundCdi(rows: { date: string; dailyPercent: string }[], through: string): BenchmarkPoint[] {
  const ordered = [...rows].filter(row => row.date <= through).sort((a,b) => a.date.localeCompare(b.date));
  if (!ordered.length) return [];
  let value = new Prisma.Decimal(100);
  const baseline = ordered[0].date;
  const points: BenchmarkPoint[] = [{ day: baseline, value: 100 }];
  for (let i=0;i<ordered.length;i++) {
    const row=ordered[i], rate=new Prisma.Decimal(row.dailyPercent);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || new Date(row.date).toISOString().slice(0,10)!==row.date || !rate.isFinite() || rate.lt(0) || rate.gt(5) || i>0 && (row.date===ordered[i-1].date || Date.parse(row.date)-Date.parse(ordered[i-1].date)>7*86400000)) throw Error("Incomplete or invalid CDI history.");
    if(i>0){value=value.mul(new Prisma.Decimal(ordered[i-1].dailyPercent).div(100).plus(1));points.push({day:row.date,value:value.toNumber()});}
  }
  return points;
}
