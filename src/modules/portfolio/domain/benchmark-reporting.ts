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
export function benchmarkInReference(points: {day:string;value:number}[], currency:'USD'|'EUR'|'BRL', usd:(FxPoint & {provider:string})[], eur:(FxPoint & {provider:string})[], native:'USD'|'EUR'|'BRL'='USD') {
  if(currency===native)return points.map(point=>({...point}));
  if(native==='BRL'){
    const rates=currency==='USD'?usd:eur;
    const converted=[];
    for(const point of points){const fx=datedFx(point.day,null,currency,rates,new Map());if(!fx)return null;converted.push({day:point.day,value:point.value/fx.rate});}
    return converted;
  }
  if(currency==='BRL'){
    const rates=native==='USD'?usd:eur;
    return benchmarkInEur(points,rates,points.map(point=>({day:point.day,rate:1})));
  }
  const euros=new Map(eur.map(point=>[`${point.day}:${point.provider}`,point]));
  const matched=usd.flatMap(point=>{
    const euro=euros.get(`${point.day}:${point.provider}`);
    return euro?[{usd:point,eur:euro}]:[];
  });
  return benchmarkInEur(points,matched.map(point=>native==='USD'?point.usd:point.eur),matched.map(point=>currency==='EUR'?point.eur:point.usd));
}
