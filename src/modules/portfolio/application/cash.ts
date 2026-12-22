import { cashFundingNote } from "../domain/cash-funding-note";
import { requireEnabledCurrencies } from "./currency-settings";
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { Prisma, type CashMovement } from "@/generated/prisma/client";
import { currentUserId, getUserDb, SCOPED_USER } from "@/lib/user-db";
import { investmentCashLeg } from "../domain/investment-cash";
import { CASH_CURRENCIES, CashBalanceError, cashDecimal, exchangeCashLegs, orderedCashLegs, replayCash, type CashCurrency, type CashLeg } from "../domain/cash-ledger";

type Tx = Prisma.TransactionClient;
export const cashFunding = new AsyncLocalStorage<{ day: string; currency: CashCurrency; amount: string; note?:string } | undefined>();
const day = (date: Date) => date.toISOString().slice(0, 10);
const availableSchemas = new WeakSet<object>();
const transactionBooks = new WeakMap<object, boolean>();
export async function cashSchemaAvailable(tx: Tx) {
  if (availableSchemas.has(tx)) return true;
  if (!("cashBook" in tx)) return false;
  const rows = await tx.$queryRaw<{ available: boolean }[]>`SELECT to_regclass('cash_books') IS NOT NULL AND to_regclass('cash_movements') IS NOT NULL AS available`;
  if (rows[0]?.available) availableSchemas.add(tx);
  return rows[0]?.available ?? false;
}
export async function cashEnabled(tx: Tx) {
  if (!await cashSchemaAvailable(tx)) return false;
  const interactive = !("$transaction" in tx);
  if (interactive && transactionBooks.has(tx)) return transactionBooks.get(tx)!;
  const enabled = Boolean(await tx.cashBook.findFirst({ select: { id: true } }));
  if (interactive) transactionBooks.set(tx, enabled);
  return enabled;
}
export async function createCashBook(tx: Tx) {
  const book = await tx.cashBook.create({ data: { userId: SCOPED_USER } });
  if (!("$transaction" in tx)) transactionBooks.set(tx, true);
  return book;
}
export function cashMovementLegs(row: CashMovement, order: number): CashLeg[] {
  const currency = row.currency as CashCurrency;
  if (!CASH_CURRENCIES.includes(currency)) throw new Error("Unsupported cash currency.");
  if (!["DEPOSIT", "WITHDRAWAL", "EXCHANGE", "TAX_FEE", "COUPON", "REDEMPTION", "DIVIDEND"].includes(row.kind) || row.amount.lt(0) || row.fxBrl.lte(0) || row.occurredOn.toISOString().slice(0, 10) > new Date().toISOString().slice(0, 10)) throw new Error("Invalid cash movement.");
  if (row.kind === "DIVIDEND" && (!row.amount.gt(0) || !row.sourceTransactionId || !row.assetId || !row.accountId || !row.scheduledOn || !/^dividend:[0-9a-f-]{36}$/.test(row.sourceKey ?? ""))) throw new Error("A dividend requires its original investment linkage.");
  if (["COUPON", "REDEMPTION"].includes(row.kind) && (!row.sourceTransactionId || !row.assetId || !row.accountId || !row.scheduledOn || row.sourceKey !== `${row.kind}:${row.assetId}:${row.accountId}:${day(row.scheduledOn)}`)) throw new Error("A confirmed receipt requires its original investment linkage.");
  if (row.kind !== "EXCHANGE" && (!row.fee.isZero() || row.toCurrency || row.toAmount || row.toFxBrl)) throw new Error("Exchange details require a currency exchange.");
  const base = { id: `cash:${row.id}`, day: day(row.occurredOn), currency, order, external: row.kind === "DEPOSIT" || row.kind === "WITHDRAWAL" };
  if (row.kind === "EXCHANGE") return exchangeCashLegs({ ...base, from: currency, paid: row.amount.toFixed(), to: row.toCurrency as CashCurrency, received: row.toAmount!.toFixed(), feeCurrency: row.feeCurrency as CashCurrency, fee: row.fee.toFixed(), order });
  return [{ ...base, order: row.kind === "DEPOSIT" ? -1 : order, expense: row.kind === "TAX_FEE", amount: (["WITHDRAWAL", "TAX_FEE"].includes(row.kind) ? row.amount.neg() : row.amount).toFixed() }];
}
/** Cash trade legs are derived from immutable original payments, never copied
 * into another investment position or funded from the reporting currency.
 */
export async function readCashLedger(tx: Tx) {
  const movements = await tx.cashMovement.findMany({ orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }, { id: "asc" }] });
  const sources = await tx.positionTransaction.findMany({ orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }, { id: "asc" }], include: { position: { select: { assetId: true, accountId: true, asset: { select: { name: true, maturityDate: true, ticker: true, quoteSymbol: true, baseCurrency: true, assetType: true, cashAccount: true } } } } } });
  const linked = new Set(movements.flatMap(row => row.sourceTransactionId ? [row.sourceTransactionId] : []));
  for (const movement of movements) if (movement.sourceTransactionId) {
    const source = sources.find(row => row.id === movement.sourceTransactionId);
    if (!source || (["COUPON", "DIVIDEND"].includes(movement.kind) ? source.kind !== "INCOME" || !source.quantity.isZero() : movement.kind !== "REDEMPTION" || source.kind !== "WITHDRAWAL" || !source.quantity.gt(0)) || source.position.assetId !== movement.assetId || source.position.accountId !== movement.accountId || +source.occurredOn !== +movement.occurredOn || !source.amountBrl.eq(movement.amount.mul(movement.fxBrl).toDecimalPlaces(2))) throw new Error("This confirmed receipt must be corrected together with its cash record.");
  }
  // Receipt/FX credits must be spendable by a later trade on the same day.
  // Keep the shared creation chronology, while all deposits still fund day start.
  const sequence = new Map([...movements, ...sources].sort((a, b) => +a.occurredOn - +b.occurredOn || +a.createdAt - +b.createdAt || a.id.localeCompare(b.id)).map((row, index) => [row.id, index * 4]));
  const legs: CashLeg[] = movements.flatMap(row => cashMovementLegs(row, sequence.get(row.id)!));
  for (const source of sources) {
    if (linked.has(source.id)) continue;
    const leg = investmentCashLeg(source, sequence.get(source.id)!);
    if (leg) legs.push(leg);
  }
  return { legs: orderedCashLegs(legs), movements, sources };
}
/** Called under the same per-user lock and transaction as every investment edit. */
export async function validateInvestmentCash(tx: Tx, previousIds?: Set<string>) {
  if (!await cashEnabled(tx)) return;
  let state = await readCashLedger(tx);
  await requireEnabledCurrencies(tx, state.legs.filter(leg => !previousIds || (!leg.id.startsWith("cash:") && !previousIds.has(leg.id))).map(leg => leg.currency));
  try { replayCash(state.legs); }
  catch (error) {
    if (!(error instanceof CashBalanceError)) throw error;
    const permission = cashFunding.getStore();
    const failed = previousIds ? state.legs.find(leg => !leg.id.startsWith("cash:") && !previousIds.has(leg.id) && leg.currency === error.currency && leg.day <= error.day && cashDecimal(leg.amount).lt(0)) : null;
    if (!failed) throw error;
    let balance = cashDecimal("0"), minimum = cashDecimal("0");
    for (const leg of state.legs.filter(row => row.currency === error.currency)) {
      balance = balance.plus(leg.amount); if (balance.lt(minimum)) minimum = balance;
    }
    const required = new CashBalanceError(failed.day, error.currency, minimum.neg().toDecimalPlaces(2, Prisma.Decimal.ROUND_UP).toFixed(2));
    if (!permission || permission.day > failed.day || permission.currency !== required.currency || cashDecimal(permission.amount).lt(required.shortfall)) throw required;
    const fxBrl = await cashRate(tx, permission.currency, permission.day);
    await tx.cashMovement.create({ data: { userId: SCOPED_USER, kind: "DEPOSIT", note: permission.note?.trim() || cashFundingNote(state.sources.find(row => row.id === failed.id)!.position.asset), occurredOn: new Date(permission.day), currency: permission.currency, amount: permission.amount, fxBrl, ...await cashReferenceRates(tx, permission.day), sourceKey: `purchase-funding:${failed.id}` } });
    state = await readCashLedger(tx);
    replayCash(state.legs);
  }
}
export async function cashRate(tx: Tx, currency: CashCurrency, on: string) {
  if (currency === "BRL") return new Prisma.Decimal(1);
  const rate = await tx.dailyQuote.findFirst({ where: { symbol: currency, quoteDate: { lte: new Date(on), gte: new Date(Date.parse(on) - 7 * 86400000) } }, orderBy: { quoteDate: "desc" }, select: { valueBrl: true } });
  if (!rate?.valueBrl.gt(0)) throw new Error(`The dated ${currency} exchange rate is unavailable.`);
  return rate.valueBrl;
}
export async function cashReferenceRates(tx: Tx, on: string) {
  const rows = await tx.dailyQuote.findMany({ where: { symbol: { in: ["USD", "EUR"] }, quoteDate: { lte: new Date(on), gte: new Date(Date.parse(on) - 7 * 86400000) } }, orderBy: { quoteDate: "desc" }, select: { symbol: true, valueBrl: true } });
  const usdRateBrl = rows.find(row => row.symbol === "USD")?.valueBrl;
  const eurRateBrl = rows.find(row => row.symbol === "EUR")?.valueBrl;
  if (!usdRateBrl?.gt(0) || !eurRateBrl?.gt(0)) throw new Error("Dated USD and EUR reference rates are required for cash.");
  return { usdRateBrl, eurRateBrl };
}
export function cashReceiptDivisor(row: CashMovement, target: CashCurrency) {
  return target === row.currency ? row.fxBrl : target === "BRL" ? new Prisma.Decimal(1) : target === "USD" ? row.usdRateBrl : row.eurRateBrl;
}
export async function prepareCashFundingRates() {
  const permission = cashFunding.getStore();
  if (!permission) return;
  const db = (await getUserDb())!;
  for (const currency of ["USD", "EUR"] as const) {
    const known = await db.dailyQuote.findFirst({ where: { symbol: currency, quoteDate: { lte: new Date(permission.day), gte: new Date(Date.parse(permission.day) - 7 * 86400000) } }, select: { id: true } });
    if (known) continue;
    const { fetchReferenceFxLatest } = await import("@/modules/quotes/infrastructure/frankfurter");
    const point = await fetchReferenceFxLatest(currency, permission.day);
    await db.dailyQuote.createMany({ data: [{ symbol: currency, quoteDate: new Date(point.day), instrumentType: "FIAT", baseCurrency: currency, valueBrl: point.value, provider: "frankfurter-ecb", fetchedAt: new Date() }], skipDuplicates: true });
  }
}
export const getCashState = cache(async () => {
  const db = await getUserDb();
  if (!db || !await cashEnabled(db)) return null;
  return readCashLedger(db);
});
export async function withCashLock<T>(operation: (tx: Tx) => Promise<T>) {
  const db = (await getUserDb())!;
  const user = await currentUserId();
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user}), hashtext(${"portfolio-edits"}))`;
    return operation(tx);
  }, { maxWait: 10_000, timeout: 60_000 });
}
