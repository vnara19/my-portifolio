import { cache } from "react";
import { cookies } from "next/headers";
import { getSessionUser } from "@/modules/auth/session";
import { parseAppLocale } from "./locale";
import { createTranslator } from "./messages";
/** Request-scoped preference only; no cross-user locale or financial cache. */
export const getAppLocale=cache(async()=>{const user=await getSessionUser();return user ? parseAppLocale(user.locale) : parseAppLocale((await cookies()).get("portfolio-language")?.value);});
export async function getServerT(){const locale=await getAppLocale();return createTranslator(locale);}
