import {z} from 'zod';
import {limitedJson} from '@/lib/request-body';
import {rejectForeignRequest} from '@/lib/same-origin-request';
import {rejectWithoutSession} from '@/modules/auth/session';
import {getSecurityExposures,type SecurityExposures} from '@/modules/quotes/infrastructure/security-exposures';
export const runtime='nodejs';
export const maxDuration=60;
const schema=z.object({securities:z.array(z.object({symbol:z.string().regex(/^[A-Z0-9][A-Z0-9.^=-]{0,29}$/),kind:z.enum(['stock','fund']),isin:z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/).nullable().optional(),currency:z.enum(['USD','EUR','BRL']).optional(),income:z.boolean()})).max(8)});
export async function POST(request:Request){
 const rejected=rejectForeignRequest(request)??await rejectWithoutSession({bucket:'public-exposures',max:30});if(rejected)return rejected;
 let input;try{input=schema.safeParse(await limitedJson(request,8192));}catch{return Response.json({message:'Invalid request.'},{status:400});}
 if(!input.success)return Response.json({message:'Invalid instruments.'},{status:400});
 const result:Record<string,SecurityExposures|null>={};
 for(let i=0;i<input.data.securities.length;i+=4)await Promise.all(input.data.securities.slice(i,i+4).map(async({income,...security})=>{try{result[security.symbol]=await getSecurityExposures(security,income);}catch{result[security.symbol]=null;}}));
 return Response.json({exposures:result},{headers:{'Cache-Control':'private, no-store'}});
}
