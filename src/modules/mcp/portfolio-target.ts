import {z} from 'zod';
/** Selection precedes all financial reads and writes. No multi-portfolio default. */
export function chooseMcpPortfolio(portfolios:{id:string}[],requested:unknown):{ok:true;portfolioId:string}|{ok:false;message:string}{
 if(requested===undefined){if(portfolios.length===1)return {ok:true,portfolioId:portfolios[0].id};return {ok:false,message:'Choose a portfolioId from portfolio_list before reading or changing financial records.'};}
 if(!z.string().uuid().safeParse(requested).success||!portfolios.some(p=>p.id===requested))return {ok:false,message:'This connection is not authorized for that portfolio.'};
 return {ok:true,portfolioId:requested as string};
}
