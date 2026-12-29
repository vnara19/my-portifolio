export const POSITION_COLUMN_IDS = ['exchange','productType','country','currency','assetClass','share','quantity','average','last','invested','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent','commission','totalDividends','totalGain','totalPercent','annualized','maturityDate','priceGain','fxGain'] as const;
export const DEFAULT_POSITION_COLUMNS = ['exchange','share','quantity','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent'];
/** Empty selection is valid. Null means no saved customization or invalid input. */
export function parsePositionColumns(input:unknown):string[]|null {
 if(Array.isArray(input)&&input.length>POSITION_COLUMN_IDS.length+(input.includes('market')?1:0))return null;
 if(Array.isArray(input))input=[...new Set(input.filter(id=>id!=='firstPurchaseDate').map(id=>id==='market'?'country':id))];
 if(!Array.isArray(input)||input.length>POSITION_COLUMN_IDS.length||input.some(id=>typeof id!=='string'||!POSITION_COLUMN_IDS.includes(id as typeof POSITION_COLUMN_IDS[number])))return null;
 return [...new Set(input)];
}

/** Old selections gain Exchange once; versioned selections retain a later explicit hide. */
export function readPositionColumns(input:unknown):string[]|null{
 if(input&&typeof input==='object'&&!Array.isArray(input)){
  const value=input as {version?:unknown;columns?:unknown};return value.version===2?parsePositionColumns(value.columns):null;
 }
 const columns=parsePositionColumns(input);return columns===null?null:columns.includes('exchange')?columns:['exchange',...columns];
}
