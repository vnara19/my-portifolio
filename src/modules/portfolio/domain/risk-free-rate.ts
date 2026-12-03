/** Only an explicit annual percentage is accepted; allocation tolerance is never reused. */
export function parseRiskFreeRate(input:unknown):string|null {
 if(typeof input!=="string"||!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(input.trim()))return null;
 const normalized=input.trim().replace(",",".");
 return Number(normalized)<=100?normalized:null;
}

/** Convert the configured effective annual percentage to an equivalent monthly return. */
export function monthlyRiskFreeRate(annual:number|null):number|null {
 return annual!==null&&Number.isFinite(annual)&&annual>=0&&annual<=100?Math.expm1(Math.log1p(annual/100)/12):null;
}
