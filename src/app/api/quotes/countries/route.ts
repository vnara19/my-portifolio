import {z} from "zod";
import {limitedJson} from "@/lib/request-body";
import {rejectForeignRequest} from "@/lib/same-origin-request";
import {rejectWithoutSession} from "@/modules/auth/session";
import {getSecurityCountries} from "@/modules/quotes/infrastructure/fund-countries";
export const runtime="nodejs";
export const maxDuration=60;
const schema=z.object({securities:z.array(z.object({symbol:z.string().regex(/^[A-Z0-9][A-Z0-9.^=-]{0,29}$/),kind:z.enum(["stock","fund"]),isin:z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/).nullable().optional(),currency:z.enum(["USD","EUR","BRL"]).optional()})).max(8)});
export async function POST(request:Request){
 const rejected=rejectForeignRequest(request)??await rejectWithoutSession({bucket:"country-exposures",max:30});if(rejected)return rejected;
 let input;try{input=schema.safeParse(await limitedJson(request,8192));}catch{return Response.json({message:"Invalid request."},{status:400});}
 if(!input.success)return Response.json({message:"Invalid instruments."},{status:400});
 const results:Record<string,Awaited<ReturnType<typeof getSecurityCountries>>>={};
 const securities=[...new Map(input.data.securities.map(row=>[row.symbol,row])).values()];
 for(let i=0;i<securities.length;i+=4)await Promise.all(securities.slice(i,i+4).map(async security=>{try{results[security.symbol]=await getSecurityCountries(security);}catch{results[security.symbol]=null;}}));
 return Response.json({exposures:results},{headers:{"Cache-Control":"private, no-store"}});
}
