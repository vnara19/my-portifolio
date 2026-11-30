import { datedFx, type FxPoint } from "./position-money";

/** Convert every index observation before computing returns; never convert a percentage. */
export function benchmarkInEur(points: { day: string; value: number }[], usd: FxPoint[], eur: FxPoint[]) {
  const converted: { day: string; value: number }[] = [];
  for (const point of points) {
    const dollar = datedFx(point.day, null, "USD", usd, new Map());
    const euro = datedFx(point.day, null, "EUR", eur, new Map());
    if (!dollar || !euro) return null;
    const value = point.value * dollar.rate / euro.rate;
    if (!Number.isFinite(value) || value <= 0) return null;
    converted.push({ day: point.day, value });
  }
  return converted;
}

/** Reference observations must be comparable; stale, future or mixed-source crosses stay unavailable. */
export function benchmarkInReference(points: {day:string;value:number}[], currency:'USD'|'EUR'|'BRL', usd:(FxPoint & {provider:string})[], eur:(FxPoint & {provider:string})[]) {
  if(currency==='USD')return points.map(point=>({...point}));
  if(currency==='BRL')return benchmarkInEur(points,usd,points.map(point=>({day:point.day,rate:1})));
  const euros=new Map(eur.map(point=>[`${point.day}:${point.provider}`,point]));
  const matched=usd.flatMap(point=>{
    const euro=euros.get(`${point.day}:${point.provider}`);
    return euro?[{usd:point,eur:euro}]:[];
  });
  return benchmarkInEur(points,matched.map(point=>point.usd),matched.map(point=>point.eur));
}
