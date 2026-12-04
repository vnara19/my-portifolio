import {emptyBondFields} from './bond-entry';
import {validBondIdentifier} from './international-bond';
/** Presentation taxonomy only: existing stored kinds and financial contracts are unchanged. */
export const FIXED_INCOME_GROUPS=[
 {value:'government',label:'Government Bonds',hint:'Sovereign debt'},
 {value:'deposits',label:'Bank Deposits',hint:'Certificates and term deposits'},
 {value:'bonds',label:'Bonds & Other Debt',hint:'Corporate, agency and other debt securities'},
] as const;
export type FixedIncomeGroup=typeof FIXED_INCOME_GROUPS[number]['value'];
export const GOVERNMENT_COUNTRIES=['Brazil','United States','Ireland','Germany','France','Other'] as const;
export function governmentBondFields(country?:string){
 const fields=emptyBondFields();
 if(!country)return fields;
 return {...fields,family:'Sovereign',issuerCountry:country==='Other'?'':country,issuer:country==='United States'?'U.S. Treasury':'',currency:country==='United States'?'USD':['Ireland','Germany','France'].includes(country)?'EUR':''};
}
export function isUsTreasuryIdentifier(identifier:string){
 const id=identifier.trim().toUpperCase(),cusip=id.startsWith('US')&&id.length===12?id.slice(2,11):id;
 return validBondIdentifier(id)&&/^912[A-Z0-9]{6}$/.test(cusip)&&validBondIdentifier(cusip);
}
