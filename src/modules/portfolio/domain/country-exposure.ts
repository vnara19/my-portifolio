/** Geographic exposure uses company/issuer countries, never a listing venue or fund domicile. */
export const OTHER_COUNTRY = "Other";
export const NO_COUNTRY = "Not Classified";
export type CountrySource = {label:string;url?:string;asOf?:string;retrievedAt?:string;note:string};
export type CountryExposure = {weights:{country:string;weight:number}[];sources:CountrySource[]};
export type CountrySecurity = {symbol:string;kind:"stock"|"fund";isin?:string|null;currency?:string};
const codes="AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const display=new Intl.DisplayNames(["en"],{type:"region"});
const countries=new Map(codes.flatMap(code=>[[code.toLowerCase(),display.of(code)!],[display.of(code)!.toLowerCase(),display.of(code)!]]));
for(const [alias,code] of Object.entries({USA:"US",UK:"GB",Brasil:"BR","United States of America":"US","Korea, Republic of":"KR","Republic of Korea":"KR","Russian Federation":"RU","Czech Republic":"CZ",Turkey:"TR","Hong Kong":"HK","Taiwan, Province of China":"TW"}))countries.set(alias.toLowerCase(),display.of(code)!);
export function normalizeCountry(value:unknown):string|null{return typeof value==="string"?countries.get(value.trim().toLowerCase())??null:null;}
export function countryExposure(country:string,source:CountrySource):CountryExposure|null{
 const normalized=normalizeCountry(country);return normalized?{weights:[{country:normalized,weight:100}],sources:[source]}:null;
}
export function nonCountryExposure():CountryExposure{return {weights:[{country:NO_COUNTRY,weight:100}],sources:[]};}
/** Provider weights are percentages of the whole fund, not just its classified holdings. */
export function validateCountryWeights(entries:{country:string;weight:number}[],source:CountrySource):CountryExposure|null{
 if(!entries.length||entries.length>300)return null;
 const seen=new Set<string>(),weights:{country:string;weight:number}[]=[];
 for(const row of entries){
  if(!Number.isFinite(row.weight)||row.weight<0||row.weight>100)return null;
  const country=normalizeCountry(row.country);if(!country)continue;
  if(seen.has(country))return null;seen.add(country);if(row.weight>0)weights.push({country,weight:row.weight});
 }
 const reported=entries.reduce((s,row)=>s+row.weight,0),known=weights.reduce((s,row)=>s+row.weight,0);
 if(reported>100.1||known<=0)return null;
 if(known>100)for(const row of weights)row.weight*=100/known;
 else if(known<100)weights.push({country:OTHER_COUNTRY,weight:100-known});
 return {weights,sources:[source]};
}
/** No future look-through on historical screens; publication lag and old data stay explicit. */
export function countryExposureAt(exposure:CountryExposure|null|undefined,asOf:string):CountryExposure|null{
 if(!exposure)return null;
 return exposure.sources.some(s=>(s.asOf??s.retrievedAt?.slice(0,10)??asOf)>asOf)?null:exposure;
}

export function holdingCountryMetadata(position:{assetType:string;productType?:string;quoteSymbol:string|null;issuerCountry?:string|null;valueCurrency:string;savingsFund?:boolean}){
 const recorded={label:"Recorded issuer country",note:"Country recorded for the security issuer or deposit institution; independent of trading currency."};
 if(position.productType==="Cryptocurrency"||position.assetType==="crypto"||position.productType==="Cash Account"||["EGLN.L","PPFD.SG","CSH2.PA"].includes(position.quoteSymbol??""))return {countryExposure:nonCountryExposure()};
 if(position.assetType==="treasury"||position.assetType==="fixed-income")return {countryExposure:countryExposure("Brazil",{...recorded,note:"Brazilian sovereign or domestic fixed-income product."})??undefined};
 if(position.assetType==="international-bond"||position.assetType==="savings")return {countryExposure:!position.savingsFund&&position.issuerCountry?countryExposure(position.issuerCountry,recorded)??undefined:undefined};
 if(position.assetType==="pension")return {};
 if(position.quoteSymbol)return {countrySecurity:{symbol:position.quoteSymbol,kind:["Stock","REIT","FII","REIT/FII"].includes(position.productType??"")?"stock":"fund",currency:position.valueCurrency} as CountrySecurity};
 return {};
}
