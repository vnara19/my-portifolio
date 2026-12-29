/** Forecasts use 30 UTC calendar days, not one calendar month or a fiscal year. */
export const PAYMENT_FORECAST_DAYS=30;
export function paymentWindowEnd(asOf:string){return new Date(Date.parse(asOf)+PAYMENT_FORECAST_DAYS*86400000).toISOString().slice(0,10);}
export function isUpcomingPayment(day:string,asOf:string){return day>asOf&&day<=paymentWindowEnd(asOf);}
