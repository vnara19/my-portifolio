"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { getPrismaClient } from "@/lib/prisma";
import { parseReportingCurrency } from "@/modules/portfolio/domain/reporting-preference";

export async function saveReportingCurrencyAction(input: unknown) {
  const user = await requireMutationUser();
  const currency = parseReportingCurrency(input);
  if (!currency) return { ok: false, message: "Choose USD, EUR or BRL." };
  try {
    const db = getPrismaClient();
    if (!db) throw Error("Database unavailable");
    await db.user.update({ where: { id: user.id }, data: { reportingCurrency: currency } });
    revalidatePath("/", "layout");
    return { ok: true, message: "Portfolio currency saved." };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "Could not save portfolio currency. Please try again." };
  }
}
