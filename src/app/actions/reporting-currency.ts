"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { getUserDb,currentPortfolioId } from "@/lib/user-db";
import { requireEnabledCurrencies } from "@/modules/portfolio/application/currency-settings";
import { parseReportingCurrency } from "@/modules/portfolio/domain/reporting-preference";

export async function saveReportingCurrencyAction(input: unknown) {
  const user = await requireMutationUser();
  const currency = parseReportingCurrency(input);
  if (!currency) return { ok: false, message: "Choose USD, EUR or BRL." };
  try {
    const db = await getUserDb();
    if (!db) throw Error("Database unavailable");
    await db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}), hashtext(${"portfolio-edits"}))`;
      await requireEnabledCurrencies(tx, [currency]);
      await tx.portfolio.update({ where: { id:await currentPortfolioId(), userId:user.id }, data: { reportingCurrency: currency } });
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Portfolio currency saved." };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "Could not save portfolio currency. Please try again." };
  }
}
