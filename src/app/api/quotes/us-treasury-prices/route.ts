import {rejectWithoutSession} from '@/modules/auth/session';
import {readUsTreasuryPrices} from '@/modules/quotes/infrastructure/us-treasury-prices';
import {US_TREASURY_PRICE_SOURCE} from '@/modules/quotes/domain/us-treasury-prices';
export const dynamic='force-dynamic';
export async function GET(){
 const denied=await rejectWithoutSession({bucket:'us-treasury-prices',max:30});if(denied)return denied;
 try{return Response.json({prices:await readUsTreasuryPrices(),source:US_TREASURY_PRICE_SOURCE,basis:'Price per USD 100 of Principal',valuation:'verified-conventional-treasuries-only'},{headers:{'Cache-Control':'private, no-store'}});}
 catch{return Response.json({prices:[],message:'The official daily reference is unavailable. No estimated price is substituted.'},{status:503,headers:{'Cache-Control':'private, no-store'}});}
}
