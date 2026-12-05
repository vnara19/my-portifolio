import { getPrismaClient } from "@/lib/prisma";
import { syncSelicReference } from "@/modules/quotes/application/selic-reference";
import { refreshBondsForUser } from "./international-bonds";
import { refreshFixedIncomeForUser } from "@/modules/portfolio/application/cdi-positions";
import { checkMonthsUpToDate } from "@/modules/portfolio/application/month-rollover";
import type { MonthRolloverOutcome, OpenCheckResponse } from "@/modules/portfolio/domain/month-rollover";
import { getQuoteRefreshSummary } from "@/modules/quotes/application/quote-refresh-summary";
import { refreshUserQuotes } from "@/modules/quotes/application/refresh-user-quotes";


export async function runOpenChecks({ now = new Date() }: { now?: Date } = {}): Promise<OpenCheckResponse> {
  const rollover = await checkMonthsUpToDate(now).catch(
    (error: unknown): MonthRolloverOutcome => ({
      state: "unavailable",
      message: describeUnexpected(error, "Could not create the reporting month."),
    }),
  );

  const prisma = getPrismaClient();
  const quoteCheck=refreshUserQuotes(now).catch(()=>false);
  const [selic,quotesChanged,...incomeChanges]=await Promise.all([
    prisma ? syncSelicReference(prisma,{now}).catch(()=>null) : null,
    quoteCheck,
    refreshFixedIncomeForUser(now).catch(()=>false),
    refreshBondsForUser(quoteCheck).catch(()=>false),
  ]);
  return {quotesChanged,fixedIncomeChanged:incomeChanges.some(Boolean)||selic?.state==='fetched',rollover,targetPlan:'disabled',summary:await getQuoteRefreshSummary(now)};
}

function describeUnexpected(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? `${fallback} ${error.message.slice(0, 200)}` : fallback;
}
