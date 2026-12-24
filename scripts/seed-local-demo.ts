/** Explicit fictional fixtures. Never import or execute this from application routes. */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parse, config } from "dotenv";
import assert from "node:assert/strict";
import { Prisma } from "../src/generated/prisma/client";
import { getPrismaClient } from "../src/lib/prisma";
import { getAuth, withSignUpOverride } from "../src/modules/auth/auth";
import { purchaseCost, purchaseNote } from "../src/modules/portfolio/domain/purchase-cost";
import { internationalBondSchema, validBondIdentifier } from "../src/modules/portfolio/domain/international-bond";
import { brazilianFixedIncomeSchema, fixedIncomeName } from "../src/modules/portfolio/domain/brazilian-fixed-income";
import { defaultAllocation, type AssetKind } from "../src/modules/portfolio/domain/asset-kinds";
import { runAsUser } from "../src/lib/user-db";
import { getCashState, readCashLedger } from "../src/modules/portfolio/application/cash";
import { replayCash } from "../src/modules/portfolio/domain/cash-ledger";

const day = (date: Date) => date.toISOString().slice(0, 10);
const now = new Date(), today = day(now);
const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
const bought = day(new Date(+first + 2 * 86400000));
const maturity = `${now.getUTCFullYear() + 5}-12-18`;
const email = "demo@portfolio.test";
const credentialsFile = "backups/local-demo-login.json";
const fx = { USD: 5, EUR: 6, BRL: 1 };
type Currency = keyof typeof fx;
type Fixture = { name: string; kind: AssetKind; currency: Currency; symbol?: string; instrument: string; price: string; quantity: string; subclass?: string; contract?: object; maturity?: string; allocation?: {assetClass:string;subclass:string;duration:string} };
const listed = (name:string,kind:AssetKind,currency:Currency,symbol:string,instrument:string,price:string,quantity:string):Fixture => ({name:`Demo ${name}`,kind,currency,symbol,instrument,price,quantity});
export const fixtures:Fixture[] = [
  listed("Apple", "us-market", "USD", "AAPL", "ACAO", "200", "5"),
  listed("S&P 500 ETF", "us-market", "USD", "VOO", "ETF", "500", "2"),
  listed("Realty Income REIT", "us-market", "USD", "O", "REIT", "50", "20"),
  {...listed("Bond ETF", "us-market", "USD", "BND", "ETF", "70", "10"),allocation:{assetClass:"Renda Fixa",subclass:"Bond ETF",duration:"-"}},
  listed("SAP", "eu-market", "EUR", "SAP.DE", "EU_STOCK", "200", "5"),
  listed("World UCITS ETF", "eu-market", "EUR", "EUNL.DE", "EU_ETF", "100", "10"),
  listed("Gold ETC", "eu-market", "EUR", "4GLD.DE", "EU_ETC", "50", "10"),
  {...listed("European Bond ETF", "eu-market", "EUR", "EUNA.DE", "EU_ETF", "5", "100"),allocation:{assetClass:"Renda Fixa",subclass:"Bond ETF",duration:"-"}},
  listed("Petrobras", "br-market", "BRL", "PETR4.SAO", "ACAO", "35", "100"),
  listed("Ibovespa ETF", "br-market", "BRL", "BOVA11.SAO", "ETF", "120", "10"),
  listed("Brazilian FII", "br-market", "BRL", "HGLG11.SAO", "FII", "150", "10"),
  {...listed("Bitcoin", "crypto", "USD", "BTC", "CRIPTO", "90000", "0.01"),subclass:"BTC"},
  {...listed("Ethereum", "crypto", "USD", "ETH", "CRIPTO", "3000", "0.3"),subclass:"Altcoin"},
  {...listed("USDC", "crypto", "USD", "USDC", "CRIPTO", "1", "500"),subclass:"Stablecoin"},
];
for (const [index, product] of (["CDB", "LCI", "LCA"] as const).entries()) {
  const contract = brazilianFixedIncomeSchema.parse({product,issuer:"Demo Bank",indexer:(["CDI","PRE","IPCA"] as const)[index],rate:["110","10","6"][index],purchaseQuantity:"1",basis:"BUSINESS_252"});
  fixtures.push({name:fixedIncomeName(contract,maturity,bought),kind:"fixed-income",currency:"BRL",instrument:product,price:"1000",quantity:"1",contract,maturity,allocation:{assetClass:"Renda Fixa",subclass:["Pós-fixado","Prefixado","IPCA"][index],duration:"Longo"}});
}
for (const [code,name] of [["SELIC","Selic"],["PREFIXADO","Prefixado"],["IPCA","IPCA+"],["RENDA","Renda+"],["EDUCA","Educa+"]]) {
  fixtures.push({...listed(`Tesouro ${name}`,"treasury","BRL",`TD:${code}:${maturity}`,"TESOURO","1000","1"),maturity,allocation:{assetClass:"Renda Fixa",subclass:code==="SELIC"?"Pós-fixado":code==="PREFIXADO"?"Prefixado":"IPCA",duration:"Longo"}});
}
for (const [index,[family,currency,country]] of ([['Sovereign','USD','United States'],['Sovereign','EUR','France'],['Corporate','USD','United States'],['Corporate','EUR','Germany'],['CD','USD','United States']] as const).entries()) {
  // Checksum-valid fixture identifier, not a claim about a real security.
  const prefix=`${currency==="USD"?"US":"XS"}00000000${index+1}`;
  const identifier=Array.from({length:10},(_,i)=>`${prefix}${i}`).find(validBondIdentifier)!;
  const contract=internationalBondSchema.parse({type:"international-bond",identifier,issuer:`Demo ${family} Issuer`,issuerCountry:country,currency,family,structure:"Fixed",faceAmount:"1000",faceValuePerBond:"1000",settlementDate:bought,maturityDate:maturity,totalPaid:"980",accruedInterestPaid:"0",valuationMode:"Cost",quotes:[],fixedCoupon:{annualRate:"4",frequency:2,anchorDate:`${now.getUTCFullYear()}-12-18`,dayCount:"30/360 US"}});
  fixtures.push({name:`Demo ${country} ${family} · ${maturity}`,kind:"international-bond",currency,instrument:"BOND",price:"980",quantity:"1000",contract,maturity,allocation:{assetClass:"Renda Fixa",subclass:"International Bonds",duration:"Longo"}});
}

async function main() {
  config({quiet:true});
  const local=parse(readFileSync(".env.docker"));
  const {validateDockerEnvironment}=await import("./docker-local.mjs");
  validateDockerEnvironment(local);
  Object.assign(process.env,local,{BETTER_AUTH_URL:"http://localhost:3000",AUTH_ALLOWED_HOSTS:"localhost:3000,127.0.0.1:3000"});
  const db=getPrismaClient()!;
  try {
    if(await db.user.count({where:{email:{not:email}}})) throw new Error("Demo setup requires a dedicated local database without real accounts.");
    const existing=await db.user.findUnique({where:{email}});
    if(existing && await db.institution.findFirst({where:{userId:existing.id,normalizedName:{in:["local-demo-v1","local-demo-v2"]}}})) {
      await runAsUser(existing.id, async () => { const state=await getCashState(); assert.ok(state); replayCash(state.legs,today); });
      console.info("Demo portfolio already exists; cash validated and no balances or transactions changed."); return;
    }
    mkdirSync("backups",{recursive:true});
    const access=existsSync(credentialsFile)?JSON.parse(readFileSync(credentialsFile,"utf8")):{email,password:`Aa9!${randomBytes(18).toString("base64url")}`};
    if(!existsSync(credentialsFile))writeFileSync(credentialsFile,JSON.stringify(access,null,2)+"\n",{mode:0o600,flag:"wx"});
    const user=existing??(await withSignUpOverride(()=>getAuth().api.signUpEmail({body:{email,password:access.password,name:"Local Demo Portfolio",locale:"pt-BR",reportingCurrency:"USD",enabledCurrencies:["USD","EUR","BRL"],riskFreeRate:2}}))).user;
    await db.$transaction(async tx=>{
      const institution=await tx.institution.create({data:{userId:user.id,name:"Fictitious Demo Portfolio",normalizedName:"local-demo-v1"}});
      const account=await tx.account.create({data:{userId:user.id,institutionId:institution.id,name:"Demo Holdings"}});
      await tx.cashBook.create({data:{userId:user.id}});
      for(const currency of ["USD","EUR","BRL"] as const)await tx.cashMovement.create({data:{userId:user.id,kind:"DEPOSIT",occurredOn:first,currency,amount:"50000",fxBrl:fx[currency],usdRateBrl:fx.USD,eurRateBrl:fx.EUR,note:"Fictitious local demo funding",sourceKey:`local-demo:${currency}`}});
      const months=[];
      for(let i=0;i<6;i++)months.push(await tx.portfolioMonth.create({data:{userId:user.id,referenceDate:new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+i,1))}}));
      const prices: {symbol:string;currency:Currency;instrument:string;price:number}[]=[{symbol:"USD",currency:"USD",instrument:"FIAT",price:5},{symbol:"EUR",currency:"EUR",instrument:"FIAT",price:6},{symbol:"^GSPC",currency:"USD",instrument:"INDEX",price:25000}];
      for(const fixture of fixtures) {
        const bond=fixture.kind==="international-bond";
        const asset=await tx.asset.create({data:{userId:user.id,normalizedKey:`local-demo:${fixture.symbol??fixture.name}`,name:fixture.name,ticker:fixture.symbol?.replace(/\.(SAO|DE|L)$/,""),quoteSymbol:fixture.symbol,baseCurrency:fixture.currency,assetType:fixture.kind,maturityDate:fixture.maturity?new Date(fixture.maturity):null,appliedOn:new Date(bought),autoIncome:fixture.kind==="fixed-income",fixedIncomeContract:fixture.contract as Prisma.InputJsonValue|undefined,cdiPercent:fixture.kind==="fixed-income"?Number((fixture.contract as {rate:string}).rate):undefined}});
        const cost=purchaseCost(bond?"1":fixture.quantity,fixture.price,bond?"0":"1",fx[fixture.currency],"BUY",undefined,true);
        const allocation=fixture.allocation??(["us-market","br-market","eu-market"].includes(fixture.kind)?{assetClass:fixture.instrument==="EU_ETC"?"Reserva":"Renda Variável",subclass:fixture.instrument==="EU_ETC"?"Commoditie":fixture.kind==="us-market"?"Ações EUA":fixture.kind==="br-market"?fixture.instrument==="FII"?"Imobiliário BR":"Ações BR":"Ações - Ex: USA",duration:"-"}:defaultAllocation(fixture.kind,fixture.symbol??null));
        for(const [index,month] of months.entries()) {
          const position=await tx.position.create({data:{userId:user.id,portfolioMonthId:month.id,accountId:account.id,assetId:asset.id,quantity:fixture.quantity,openingQuantity:index?fixture.quantity:"0",unitPriceBrl:bond?undefined:cost.unitPriceBrl,totalBrl:cost.amountBrl,exchangeRateBrl:fx[fixture.currency],calculationStartDate:fixture.kind==="fixed-income"?new Date(bought):undefined}});
          await tx.positionAllocation.create({data:{userId:user.id,positionId:position.id,...allocation,subclass:fixture.subclass??allocation.subclass,weight:"1",ratePercent:fixture.kind==="fixed-income"?Number((fixture.contract as {rate:string}).rate):undefined}});
          if(index===0)await tx.positionTransaction.create({data:{userId:user.id,positionId:position.id,kind:"CONTRIBUTION",occurredOn:new Date(bought),quantity:fixture.quantity,unitPriceBrl:bond?undefined:cost.unitPriceBrl,amountBrl:cost.amountBrl,note:bond?`Bond acquisition: ${fixture.currency} 980 total paid including accrued interest and fees; FX ${fx[fixture.currency]} BRL/${fixture.currency}.`:purchaseNote({price:fixture.price,commission:"1",currency:fixture.currency,occurredOn:bought},fixture.quantity,String(fx[fixture.currency]),true)}});
        }
        if(fixture.symbol)prices.push({symbol:fixture.symbol,currency:fixture.currency,instrument:fixture.instrument,price:Number(fixture.price)*fx[fixture.currency]});
      }
      const daily=[];
      for(let tick=0;+first+tick*86400000<=+new Date(today);tick++) {
        const quoteDate=new Date(+first+tick*86400000);
        for(const item of prices)daily.push({symbol:item.symbol,quoteDate,instrumentType:item.instrument,baseCurrency:item.currency,valueBrl:item.price*(item.instrument==="FIAT"?1:1+0.03*Math.sin(tick/14)+tick*0.00015),provider:"local-demo",fetchedAt:now});
      }
      await tx.dailyQuote.createMany({data:daily,skipDuplicates:true});
      for(const month of months)await tx.marketQuote.createMany({data:prices.map(item=>({referenceDate:month.referenceDate,symbol:item.symbol,instrumentType:item.instrument,baseCurrency:item.currency,valueBrl:item.price,quoteDate:month.referenceDate})),skipDuplicates:true});
      await tx.quoteSymbol.createMany({data:prices.map(item=>({symbol:item.symbol,instrumentType:item.instrument,baseCurrency:item.currency,status:"ACTIVE" as const,lastSuccessAt:now,lastAttemptAt:now,historySyncedUntil:new Date(today),historyAttemptedAt:now})),skipDuplicates:true});
      // Synthetic rate fixtures are labeled; these are not published market data.
      await tx.rateObservation.createMany({data:Array.from({length:Math.floor((+new Date(today)-+first)/86400000)+1},(_,i)=>["CDI","IPCA"].map(indexer=>({indexer,date:new Date(+first+i*86400000),dailyPercent:indexer==="CDI"?"0.04":"0.01",source:"local-demo",fetchedAt:now}))).flat(),skipDuplicates:true});
      replayCash((await readCashLedger(tx)).legs,today);
    },{timeout:120000});
    await runAsUser(user.id,async()=>{
      const state=await getCashState();assert.ok(state);const replay=replayCash(state.legs,today);
      for(const [currency,balance] of replay.balances)assert.ok(balance.gte(0),`Negative ${currency} demo cash.`);
      console.info(JSON.stringify({database:"Docker loopback only",email,assets:fixtures.length,months:6,cash:Object.fromEntries([...replay.balances].map(([currency,value])=>[currency,value.toFixed(2)])),credentialsFile}));
    });
  } finally {await db.$disconnect();}
}
if(process.argv[1]?.endsWith("seed-local-demo.ts")) main().catch(error=>{console.error(error instanceof Error?error.message:"Demo setup failed.");process.exitCode=1;});
