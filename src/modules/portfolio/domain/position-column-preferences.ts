export const POSITION_COLUMN_IDS = ['exchange','productType','market','country','currency','assetClass','share','quantity','average','last','invested','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent','commission','totalDividends','totalGain','totalPercent','annualized','maturityDate','priceGain','fxGain'] as const;
export const DEFAULT_POSITION_COLUMNS = ['share','quantity','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent'];
/** Empty selection is valid. Null means no saved customization or invalid input. */
export function parsePositionColumns(input:unknown):string[]|null {
 if(Array.isArray(input))input=input.filter(id=>id!=='firstPurchaseDate');
 if(!Array.isArray(input)||input.length>POSITION_COLUMN_IDS.length||input.some(id=>typeof id!=='string'||!POSITION_COLUMN_IDS.includes(id as typeof POSITION_COLUMN_IDS[number])))return null;
 return [...new Set(input)];
}
