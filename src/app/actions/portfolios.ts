'use server';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {unstable_rethrow} from 'next/navigation';
import {requireMutationUser} from '@/modules/auth/session';
import {getCurrencySettings} from '@/modules/portfolio/application/currency-settings';
import {currentPortfolioId} from '@/lib/user-db';
import {createPortfolio,deletePortfolio,verifyPortfolio,renamePortfolio,portfolioCopyDefaults,updatePortfolio} from '@/modules/portfolio/application/portfolios';
async function select(id:string){(await cookies()).set('portfolio-id',id,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:60*60*24*365});revalidatePath('/','layout');}
function failure(error:unknown){unstable_rethrow(error);return {ok:false as const,message:error instanceof Error&&error.name==='Error'?error.message:'Could not update the portfolio. Please try again.'};}
export async function switchPortfolioAction(id:string){await requireMutationUser();try{await verifyPortfolio(id);await select(id);return {ok:true as const};}catch(e){return failure(e);}}
export async function createPortfolioAction(input:unknown){await requireMutationUser();try{const p=await createPortfolio(input);await select(p.id);return {ok:true as const};}catch(e){return failure(e);}}
export async function copyPortfolioAction(name:string){await requireMutationUser();try{const p=await createPortfolio(await portfolioCopyDefaults(name),await currentPortfolioId());await select(p.id);return {ok:true as const};}catch(e){return failure(e);}}
export async function deletePortfolioAction(id:string,name:string){await requireMutationUser();try{const next=await deletePortfolio(id,name);await select(next);return {ok:true as const};}catch(e){return failure(e);}}
export async function renamePortfolioAction(name:string){await requireMutationUser();try{await renamePortfolio(name);revalidatePath('/','layout');return {ok:true as const};}catch(e){return failure(e);}}

export async function updatePortfolioAction(input:unknown,expectedId:string){await requireMutationUser();try{await updatePortfolio(input,expectedId);revalidatePath('/','layout');return {ok:true as const};}catch(e){return failure(e);}}

export async function readPortfolioEditAction(expectedId:string){await requireMutationUser();try{if(expectedId!==await currentPortfolioId())throw Error('The portfolio changed. Reopen the editor.');return {ok:true as const,settings:await getCurrencySettings()};}catch(e){return failure(e);}}
