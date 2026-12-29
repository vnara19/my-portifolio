import { cache } from 'react';
import { getPrismaClient } from './prisma';
/** Cookie and OAuth references are selectors, never proof of ownership. */
export const resolvePortfolioForUser = cache(async (userId:string, requested?:string) => {
 const db=getPrismaClient();if(!db)throw Error('Database unavailable.');
 const portfolios=await db.portfolio.findMany({where:{userId},orderBy:[{createdAt:'asc'},{id:'asc'}]});
 const selected=portfolios.find(p=>p.id===requested)??portfolios[0];
 if(!selected)throw Error('No portfolio is available.');
 return selected;
});
