"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireMutationUser } from "@/modules/auth/session";
import { parseRiskFreeRate } from "@/modules/portfolio/domain/risk-free-rate";
import { getUserDb,currentPortfolioId } from "@/lib/user-db";

export async function saveRiskFreeRateAction(input: unknown) {
  const user = await requireMutationUser();
  const parsed = parseRiskFreeRate(input);
  if (parsed === null)
    return { ok: false, message: "Use an annual rate from 0% to 100%, with at most two decimal places." };
  try {
    const db = await getUserDb();
    if (!db) throw new Error("Database unavailable");
    await db.portfolio.update({ where: { id:await currentPortfolioId(), userId:user.id }, data: { riskFreeRate: parsed } });
    revalidatePath("/");
    revalidatePath("/configuracao");
    revalidatePath("/analysis");
    return { ok: true, message: "Risk-Free Rate saved. Risk metrics have been recalculated." };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "Could not save Risk-Free Rate. Please try again." };
  }
}
