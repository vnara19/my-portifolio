import { currentPortfolioId } from "@/lib/user-db";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { getUserDb, currentUserId } from "@/lib/user-db";
import { CASH_CURRENCIES, type CashCurrency } from "../domain/cash-ledger";
import { assetCashCurrency, CurrencyRequiredError, parseEnabledCurrencies, validateCurrencySelection, type CurrencySettings } from "../domain/currency-settings";
type Db = Prisma.TransactionClient;
export async function readCurrencySettings(db: Db, id: string, reportingCurrency?: string): Promise<CurrencySettings> {
  const [user, assets, movements,financial,otherPortfolios] = await Promise.all([
    db.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:id }, select: { enabledCurrencies: true, reportingCurrency: true } }),
    db.asset.findMany({ where: { OR: [{ positions: { some: {} } }, { cashAccount: true }] }, select: { baseCurrency: true, assetType: true } }),
    db.cashMovement.findMany({ select: { currency: true, toCurrency: true, feeCurrency: true } }),
    db.user.findUniqueOrThrow({where:{id},select:{financialCurrency:true}}),
    db.portfolio.findMany({where:{userId:id,id:{not:await currentPortfolioId()}},select:{enabledCurrencies:true}}),
  ]);
  const incomeCurrency=financial.financialCurrency&&!otherPortfolios.some(p=>p.enabledCurrencies.includes(financial.financialCurrency!))?financial.financialCurrency:null;
  const used = new Set([incomeCurrency,reportingCurrency ?? user.reportingCurrency, ...assets.map(asset => assetCashCurrency(asset.baseCurrency, asset.assetType)), ...movements.flatMap(row => [row.currency, row.toCurrency, row.feeCurrency])]);
  const locked = CASH_CURRENCIES.filter(code => used.has(code));
  return { locked, enabled: CASH_CURRENCIES.filter(code => user.enabledCurrencies.includes(code) || locked.includes(code)) };
}
/** Private settings are deduplicated only inside the current server request. */
export const getCurrencySettings = cache(async (): Promise<CurrencySettings> => {
  const db = await getUserDb();
  return db ? readCurrencySettings(db, await currentUserId()) : { enabled: ["USD"], locked: ["USD"] };
});
/** Ordinary pages need only the saved selection; usage is audited in Settings
 * and under the mutation lock, rather than rescanning financial history per page. */
export const getEnabledCurrencySettings = cache(async (): Promise<CurrencySettings> => {
  const db = await getUserDb();
  if (!db) return { enabled: ["USD"], locked: ["USD"] };
  const user = await db.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:await currentUserId() }, select: { enabledCurrencies: true, reportingCurrency: true } });
  return { enabled: CASH_CURRENCIES.filter(code => user.enabledCurrencies.includes(code) || user.reportingCurrency === code), locked: CASH_CURRENCIES.filter(code => user.reportingCurrency === code) };
});
export async function requireEnabledCurrencies(db: Db, codes: string[]) {
  const user = await db.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:await currentUserId() }, select: { enabledCurrencies: true } });
  for (const code of codes) if (CASH_CURRENCIES.includes(code as CashCurrency) && !user.enabledCurrencies.includes(code)) throw new CurrencyRequiredError(code as CashCurrency);
}
export async function changeEnabledCurrencies(input: unknown, addOnly = false) {
  const selected = parseEnabledCurrencies(input); if (!selected) throw new Error("Select at least one supported currency.");
  const db = (await getUserDb())!, id = await currentUserId();
  await db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}), hashtext(${"portfolio-edits"}))`;
    const current = await readCurrencySettings(tx, id);
    const next = addOnly ? CASH_CURRENCIES.filter(code => current.enabled.includes(code) || selected.includes(code)) : selected;
    const user = await tx.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:id }, select: { benchmark: true } });
    if (user.benchmark === "CDI" && !next.includes("BRL")) throw new Error("Choose another benchmark before disabling BRL.");
    validateCurrencySelection(next, current.locked);
    await tx.portfolio.update({ where: { id:await currentPortfolioId(), userId:id }, data: { enabledCurrencies: next } });
  }, { maxWait: 10_000, timeout: 60_000 });
}
