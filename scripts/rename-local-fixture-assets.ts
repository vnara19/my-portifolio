/** Explicitly requested display-name update; no identifiers, contracts or financial records change. */
import 'dotenv/config';
import {writeFile} from 'node:fs/promises';
import {getPrismaClient} from '../src/lib/prisma';
async function main(){
 const url=new URL(process.env.DATABASE_URL!);if(!['localhost','127.0.0.1'].includes(url.hostname)||url.port!=='5433')throw Error('Docker only.');
 const db=getPrismaClient()!;
 try{
  const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'},select:{id:true}});
  const rows=await db.asset.findMany({where:{userId:user.id,name:{contains:'Demo'}},select:{id:true,name:true,ticker:true,assetType:true,maturityDate:true}});
  const names:Record<string,string>={AAPL:'Apple Inc.',VOO:'Vanguard S&P 500 ETF',BTC:'Bitcoin',ETH:'Ethereum',USDC:'USD Coin',O:'Realty Income',BND:'Vanguard Total Bond Market ETF',SAP:'SAP SE',EUNL:'iShares Core MSCI World UCITS ETF',EUNA:'iShares Core Global Aggregate Bond UCITS ETF','4GLD':'Xetra-Gold',PETR4:'Petrobras PN',BOVA11:'BOVA11 · ETF Ibovespa',HGLG11:'HGLG11 · Fundo Imobiliário'};
  const changes=rows.flatMap(row=>{let name=names[row.ticker??''];if(row.assetType==='treasury')name=row.name.replace(/^Demo /,'')+(row.maturityDate?' '+row.maturityDate.getUTCFullYear():'');if(row.assetType==='pension')name='Previdência Empresarial · Irlanda';return name?[{id:row.id,before:row.name,after:name}]:[];});
  await writeFile(`backups/before-fixture-names-${Date.now()}.json`,JSON.stringify(changes,null,2),{mode:0o600});
  await db.$transaction(changes.map(row=>db.asset.update({where:{id:row.id,userId:user.id,name:row.before},data:{name:row.after}})));
  console.log(`Updated ${changes.length} fixture names; contracts, transactions, quantities and cash unchanged.`);
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Fixture rename failed');process.exitCode=1;});
