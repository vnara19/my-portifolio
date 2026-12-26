"use server";
import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { requireMutationUser } from '@/modules/auth/session';
import { getPrismaClient } from '@/lib/prisma';
import { parsePositionColumns } from '@/modules/portfolio/domain/position-column-preferences';

export async function savePositionColumnsAction(input:unknown){
 const user=await requireMutationUser();
 const columns=parsePositionColumns(input);
 if(columns===null)return {ok:false,message:'Invalid column selection.'};
 try{
  const db=getPrismaClient();if(!db)throw Error('Database unavailable');
  await db.user.update({where:{id:user.id},data:{positionColumns:{version:2,columns}}});
  revalidatePath('/posicoes');
  return {ok:true,message:'Columns saved.'};
 }catch(error){unstable_rethrow(error);return {ok:false,message:'Could not save columns. Please try again.'};}
}
