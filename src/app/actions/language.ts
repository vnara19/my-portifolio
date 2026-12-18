"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { getPrismaClient } from "@/lib/prisma";
import { APP_LOCALES } from "@/lib/i18n/locale";
export async function saveLanguageAction(input:unknown){
  const user=await requireMutationUser();
  if(!APP_LOCALES.includes(input as typeof APP_LOCALES[number]))return {ok:false,message:"Choose English or Português (Brasil)."};
  try {
    await getPrismaClient()!.user.update({where:{id:user.id},data:{locale:input as string}});
    (await cookies()).set("portfolio-language",input as string,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:31536000});
    revalidatePath("/","layout");
    return {ok:true,message:"Language saved."};
  }catch(error){unstable_rethrow(error);return {ok:false,message:"Could not save your language. Please try again."};}
}
