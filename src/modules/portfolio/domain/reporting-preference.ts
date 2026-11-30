export const REPORTING_CURRENCIES=['USD','EUR','BRL'] as const;
export type ReportingCurrency=typeof REPORTING_CURRENCIES[number];
export function parseReportingCurrency(value:unknown):ReportingCurrency|null{return REPORTING_CURRENCIES.includes(value as ReportingCurrency)?value as ReportingCurrency:null;}
