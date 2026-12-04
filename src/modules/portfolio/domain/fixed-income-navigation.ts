import {emptyBondFields} from './bond-entry';
import {validBondIdentifier} from './international-bond';
/** Navigation regions never replace the instrument's actual issuer country. */
export const FIXED_INCOME_REGIONS=['Brazil','United States','Europe'] as const;
export type FixedIncomeGroup='government'|'deposits'|'bonds';
export function fixedIncomeProducts(region:string){
 if(region==='Brazil')return [
  {value:'government',label:'Tesouro Direto',hint:'Government Bonds'},
  {value:'deposits',label:'Bank Deposits',hint:'CDB, LCI & LCA'},
 ];
 if(region==='United States')return [
  {value:'government',label:'U.S. Treasuries',hint:'Government Bonds'},
  {value:'bonds',label:'Bonds',hint:'Corporate, Agency & Municipal'},
 ];
 if(region==='Europe')return [{value:'bonds',label:'Bonds',hint:'Government & Corporate Bonds'}];
 return [];
}
export function bondIssuerCountryDefault(region?:string){
 return region==='Brazil'||region==='United States'?region:'';
}
export function governmentBondFields(country?:string){
 const fields=emptyBondFields();
 if(!country)return fields;
 return {...fields,family:'Sovereign',issuerCountry:country==='Other'?'':country,issuer:country==='United States'?'U.S. Treasury':'',currency:country==='United States'?'USD':['Ireland','Germany','France'].includes(country)?'EUR':''};
}
export function isUsTreasuryIdentifier(identifier:string){
 const id=identifier.trim().toUpperCase(),cusip=id.startsWith('US')&&id.length===12?id.slice(2,11):id;
 return validBondIdentifier(id)&&/^912[A-Z0-9]{6}$/.test(cusip)&&validBondIdentifier(cusip);
}
