export type ListingVenue={exchange:string;ticker:string;providerSymbol:string};
const suffixVenues:Record<string,string>={SAO:'B3',SA:'B3',DE:'XETRA',PA:'EURONEXT',AS:'EURONEXT',BR:'EURONEXT',LS:'EURONEXT',L:'LSE',F:'FWB',MU:'MUNICH',SG:'STUTTGART',BE:'BERLIN',MI:'MILAN',SW:'SIX',ST:'OMXSTO',HE:'OMXHEX',CO:'OMXCOP',OL:'OSL',VI:'VIE'};
const aliases:Record<string,string>={NASDAQ:'NASDAQ',NASDAQGS:'NASDAQ',NASDAQGM:'NASDAQ',NASDAQCM:'NASDAQ',NMS:'NASDAQ',NGM:'NASDAQ',NCM:'NASDAQ',NYSE:'NYSE',NYQ:'NYSE',NYSEARCA:'NYSEARCA',PCX:'NYSEARCA',NYSEAMERICAN:'AMEX',AMEX:'AMEX',ASE:'AMEX',BATS:'BATS',B3:'B3',SAOPAULO:'B3',SAO:'B3',XETRA:'XETRA',XETR:'XETRA',GER:'XETRA',GETTEX:'GETTEX',TRADEGATE:'TRADEGATE',EURONEXT:'EURONEXT',PARIS:'EURONEXT',AMSTERDAM:'EURONEXT',BRUSSELS:'EURONEXT',LISBON:'EURONEXT',LONDON:'LSE',LSE:'LSE',FRANKFURT:'FWB',FWB:'FWB',MUNICH:'MUNICH',STUTTGART:'STUTTGART',BERLIN:'BERLIN',MILAN:'MILAN',SIX:'SIX',SWISS:'SIX'};
/** Canonical listing venue, not the broker or the venue where an order was executed. */
export function canonicalExchange(value:string|null|undefined){if(!value)return null;return aliases[value.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'')]??null;}
/** Provider suffixes identify listings. They never supply a settlement currency. */
export function listingVenue(symbol:string,observedExchange?:string|null):ListingVenue|null{
 const raw=symbol.trim().toUpperCase(),qualified=/^([A-Z][A-Z0-9]*):(.+)$/.exec(raw);
 if(qualified){const exchange=canonicalExchange(qualified[1]);return exchange?{exchange,ticker:qualified[2],providerSymbol:raw}:null;}
 const suffix=/^(.+)\.([A-Z]+)$/.exec(raw);
 if(suffix&&suffixVenues[suffix[2]])return {exchange:suffixVenues[suffix[2]],ticker:suffix[1],providerSymbol:raw};
 const exchange=canonicalExchange(observedExchange);
 return exchange?{exchange,ticker:raw,providerSymbol:raw}:null;
}
