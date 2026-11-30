import { cache } from "react";
import { getPrismaClient } from "@/lib/prisma";
import { getSessionUser } from "@/modules/auth/session";
import { parseReportingCurrency, type ReportingCurrency } from "../domain/reporting-preference";

/** Request-local preference: never share a private account setting across users. */
export const getReportingCurrency = cache(async (): Promise<ReportingCurrency> => {
  const user = await getSessionUser();
  if (!user) return "USD";
  const db = getPrismaClient();
  if (!db) return "USD";
  const saved = await db.user.findUnique({ where: { id: user.id }, select: { reportingCurrency: true } });
  return parseReportingCurrency(saved?.reportingCurrency) ?? "USD";
});
