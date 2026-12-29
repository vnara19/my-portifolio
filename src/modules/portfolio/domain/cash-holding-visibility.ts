import { cashDecimal } from "./cash-ledger";
import type { PositionFilters } from "../presentation/position-filters";
export function cashHoldingVisible(currency:string,amount:string,showZero:boolean,filters:PositionFilters,cashLabel:string) {
 if(!showZero&&cashDecimal(amount).isZero())return false;
 if(filters.classes.length&&!filters.classes.includes("Caixa"))return false;
 if(filters.types.length&&!filters.types.includes("Cash"))return false;
 if(filters.currencies.length&&!filters.currencies.includes(currency))return false;
 if(filters.maturities.length)return false;
 const country=({USD:'United States',EUR:'Europe',BRL:'Brazil'} as Record<string,string>)[currency];
 if(filters.markets?.length&&!filters.markets.includes(country))return false;
 return !filters.search||`${currency} ${cashLabel}`.toLowerCase().includes(filters.search.toLowerCase());
}
