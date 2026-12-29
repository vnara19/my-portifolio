import {canonicalExchange} from '@/modules/quotes/domain/listing-venue';
import {bondReference} from './bond-reference';
import {isUsTreasuryIdentifier,type FixedIncomeGroup} from './fixed-income-navigation';
import type {AssetKind} from './asset-kinds';
import type {TreasuryCatalogBond} from '@/modules/quotes/domain/treasury';
export type ImportPositionDefaults={category:'fixed'|'listed'|'crypto';kind:AssetKind;group?:FixedIncomeGroup;country?:string|null;ticker?:string;product?:'CDB'|'LCI'|'LCA';issuer?:string;indexer?:'CDI'|'PRE'|'IPCA';rate?:string;maturity?:string;summary:string[]};
const validDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
/** File namespaces identify a product family, never invented contract terms. */
export function importPositionDefaults(symbol:string):ImportPositionDefaults|null{
 if(/^FIXED:/i.test(symbol)){
  let body=symbol.replace(/^FIXED:/i,'').trim();
  const date=/(\d{4}-\d{2}-\d{2})$/.exec(body)?.[1],maturity=date&&validDay(date)?date:undefined;
  if(maturity)body=body.slice(0,-10).trim();
  const product=/(?:^|\s)(CDB|LCI|LCA)(?:\s|$)/i.exec(body)?.[1].toUpperCase() as 'CDB'|'LCI'|'LCA'|undefined;
  const terms=/(?:\s|^)(IPCA\s*\+\s*(\d+(?:[.,]\d+)?)\s*%|(\d+(?:[.,]\d+)?)\s*%\s*CDI|(\d+(?:[.,]\d+)?)\s*%)$/i.exec(body);
  const indexer=terms?(terms[2]?'IPCA':terms[3]?'CDI':'PRE'):undefined;
  const rawRate=terms?.[2]??terms?.[3]??terms?.[4],rate=rawRate&&Number(rawRate.replace(',','.'))>0&&Number(rawRate.replace(',','.'))<=1000?rawRate.replace(',','.'):undefined;
  const prefix=product&&new RegExp(`^${product}\\s+`,'i').test(body);
  const issuer=prefix&&terms?body.slice(product!.length,terms.index).trim():undefined;
  return {category:'fixed',kind:'fixed-income',group:'deposits',country:'Brazil',product,indexer,rate,maturity,...issuer&&issuer.length<=40?{issuer}:{},summary:['Fixed Income','Brazil','Bank Deposits',...(product?[product]:[])]};
 }
 if(/^TESOURO:/i.test(symbol))return {category:'fixed',kind:'treasury',group:'government',country:'Brazil',summary:['Fixed Income','Brazil','Tesouro Direto']};
 if(/^BOND:/i.test(symbol)){
  const identifier=symbol.replace(/^BOND:/i,'').trim(),reference=bondReference(identifier),government=isUsTreasuryIdentifier(identifier);
  return {category:'fixed',kind:'international-bond',group:government?'government':'bonds',country:government?'United States':reference?.issuerCountry??null,summary:['Fixed Income',...(government?['United States','U.S. Treasuries']:['Bonds'])]};
 }
 const raw=symbol.trim().toUpperCase(),crypto=/^CRYPTO:(.+?)(?:[-/]?USD)$/.exec(raw);
 if(crypto)return {category:'crypto',kind:'crypto',ticker:crypto[1],summary:['Cryptocurrencies']};
 const qualified=/^([^:]+):(.+)$/.exec(raw),exchange=qualified?canonicalExchange(qualified[1]):null;
 if(qualified&&exchange){const kind=exchange==='B3'?'br-market':['NASDAQ','NYSE','NYSEARCA','AMEX','BATS'].includes(exchange)?'us-market':'eu-market';return {category:'listed',kind,ticker:qualified[2],summary:['Listed Assets',exchange]};}
 return null;
}
function treasuryFamily(name:string){const normalized=name.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();return ['EDUCA','RENDA','SELIC','IPCA','IGPM','PREFIXADO'].find(key=>normalized.includes(key))??null;}
/** Use an exact official identity, or a unique family/maturity match. Never choose a nearby date. */
export function matchImportTreasury(symbol:string,bonds:TreasuryCatalogBond[]){
 const body=symbol.replace(/^TESOURO:/i,''),maturity=/(\d{4}-\d{2}-\d{2})$/.exec(body)?.[1];
 if(!maturity||!validDay(maturity))return null;
 const family=treasuryFamily(body);if(!family)return null;
 const coupons=/JUROS|SEMESTR/i.test(body);
 const matches=bonds.filter(bond=>bond.maturityDate===maturity&&treasuryFamily(bond.type)===family&&/JUROS|SEMESTR/i.test(bond.type)===coupons);
 return matches.length===1?matches[0]:null;
}
