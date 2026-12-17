"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { changeEnabledCurrencies } from "@/modules/portfolio/application/currency-settings";
export async function saveEnabledCurrenciesAction(input: unknown, addOnly = false) {
  await requireMutationUser();
  try { await changeEnabledCurrencies(input, addOnly); revalidatePath("/", "layout"); return { ok: true, message: "Currencies saved." }; }
  catch (error) { unstable_rethrow(error); return { ok: false, message: error instanceof Error ? error.message : "Currencies could not be saved." }; }
}
