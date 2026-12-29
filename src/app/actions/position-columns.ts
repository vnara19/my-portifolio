"use server";
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { requireMutationUser } from '@/modules/auth/session';
import { getUserDb,currentPortfolioId } from '@/lib/user-db';
import { parsePositionColumns } from '@/modules/portfolio/domain/position-column-preferences';

export async function savePositionColumnsAction(input:unknown){
 const user=await requireMutationUser();
 const columns=parsePositionColumns(input);
 if(columns===null)return {ok:false,message:'Invalid column selection.'};
 try{
  const db=await getUserDb();if(!db)throw Error('Database unavailable');
  await db.portfolio.update({where:{id:await currentPortfolioId(),userId:user.id},data:{positionColumns:{version:2,columns}}});
  revalidatePath('/posicoes');
  return {ok:true,message:'Columns saved.'};
 }catch(error){unstable_rethrow(error);return {ok:false,message:'Could not save columns. Please try again.'};}
}
