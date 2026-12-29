/** Stable category symbols when a verified issuer image is unavailable. */
export function assetFallback(symbol:string,name:string,assetType:string|null,productType?:string|null){
 if(assetType==='pension')return 'pension';
 const identity=`${symbol} ${name}`;
 if(assetType==='crypto')return 'crypto';
 if(assetType==='treasury')return 'tesouro';
 if(/\b(treasury|treasuries)\b/i.test(identity))return 'government';
 if(/\b(CDB|LCI|LCA)\b/i.test(identity)||assetType==='fixed-income')return 'bank';
 if(['REIT','FII'].includes(productType??'')||/\b(REIT|FII)\b|fundo.*imobili[aá]rio|real estate investment trust/i.test(identity)||/^HGLG11(?:\.|$)/i.test(symbol))return 'property';
 if(assetType==='international-bond')return 'bond';
 return 'security';
}
