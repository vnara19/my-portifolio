/** Worksheet identity only. A listing venue is not proof of the execution venue. */
export type FileAsset={name:string;ticker:string|null;quoteSymbol:string|null;assetType:string|null;baseCurrency:string;maturityDate?:Date|string|null;bondIdentifier?:string|null;fileSymbol?:string};
export const transactionSymbolKey=(symbol:string,currency:string)=>`${symbol}\u0000${currency}`;
export function transactionAssetSymbol(asset:FileAsset,exchange?:string|null){
 const raw=asset.quoteSymbol??asset.ticker??asset.name;
 if(asset.assetType==='crypto')return `CRYPTO:${(asset.ticker??raw).replace(/[-/]USD$/,'')}USD`;
 const maturity=asset.maturityDate instanceof Date?asset.maturityDate.toISOString().slice(0,10):asset.maturityDate?.slice(0,10);
 if(asset.assetType==='treasury'){
  const parts=raw.split(':');return `TESOURO:${(parts[1]??asset.ticker??asset.name).replace(/^TESOURO-?/,'').replace(/\s+/g,'')}${maturity??parts[2]??''}`;
 }
 if(asset.assetType==='international-bond')return `BOND:${asset.bondIdentifier??asset.ticker??cleanFixedName(asset.name)}`;
 if(asset.assetType==='fixed-income')return `FIXED:${cleanFixedName(asset.name)}${maturity?` ${maturity}`:''}`;
 if(/^[A-Z][A-Z0-9._-]*:/.test(raw))return raw;
 const venues:Record<string,string>={NASDAQ:'NASDAQ',NASDAQGS:'NASDAQ',NASDAQGM:'NASDAQ',NASDAQCM:'NASDAQ',NYSE:'NYSE',NYSEARCA:'NYSEARCA',XETRA:'XETRA',GETTEX:'GETTEX',TRADEGATE:'TRADEGATE',EURONEXT:'EURONEXT',PARIS:'EURONEXT',AMSTERDAM:'EURONEXT',BRUSSELS:'EURONEXT',LISBON:'EURONEXT',LSE:'LSE',LONDON:'LSE',B3:'B3',SAOPAULO:'B3'};
 const venue=exchange?venues[exchange.toUpperCase().replace(/[^A-Z0-9]/g,'')]:null;
 return venue?`${venue}:${raw.replace(/\.(?:SAO|SA|DE|PA|AS|BR|LS|L)$/,'')}`:`MARKET:${raw}`;
}
function cleanFixedName(name:string){return name.replace(/(?:\s*·\s*\d{4}-\d{2}-\d{2})+$/,'').trim();}
/** Exact identities first; a bare ticker never resolves two owned listings. */
export function matchingFileAssets<T extends FileAsset>(symbol:string,assets:T[]):T[]{
 const same=(value:string|null|undefined)=>value?.toUpperCase()===symbol.toUpperCase();
 const exact=assets.filter(asset=>[asset.name,asset.ticker,asset.quoteSymbol,asset.fileSymbol,transactionAssetSymbol(asset)].some(same));
 if(exact.length)return exact;
 return [];
}

/** A verified owned asset can supply a trade currency; receipts require explicit review. */
export function fillFileTradeCurrencies<T extends {symbol:string;side:string;currency:string}>(rows:T[],assets:FileAsset[],bindings:Record<string,string>={}){
 let changed=false;
 const result=rows.map(row=>{
  if(row.currency||!['Buy','Sell'].includes(row.side))return row;
  const chosen=bindings[row.symbol];
  const matches=chosen?assets.filter(asset=>(asset as FileAsset&{id?:string}).id===chosen):matchingFileAssets(row.symbol,assets);
  if(matches.length!==1)return row;
  const currency=matches[0].assetType==='crypto'?'USD':matches[0].baseCurrency;
  if(!['USD','EUR','BRL'].includes(currency))return row;
  changed=true;return {...row,currency};
 });
 return changed?result:rows;
}
