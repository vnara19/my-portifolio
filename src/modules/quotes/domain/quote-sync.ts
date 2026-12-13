
/** Market prices become due after five minutes; daily reference FX is rechecked after 15 minutes. History failures retry after 24 hours; transient quote failures retry after 5 minutes with bounded backoff. */

// Apply retry backoff after network failures.

import { addMonths, lastDayOf, toDateKey } from "@/modules/quotes/domain/calendar";
import { HISTORY_BACKFILL_MONTHS } from "@/modules/quotes/domain/history-backfill";


export const QUOTE_DUE_AFTER_MS = 5 * 60 * 1000;
export const REFERENCE_QUOTE_DUE_AFTER_MS = 15 * 60 * 1000;

export const HISTORY_RETRY_AFTER_MS = 24 * 60 * 60 * 1000;
export const MAX_QUOTES_PER_RUN = 150;
export const MAX_HISTORIES_PER_RUN = 10;

const MINUTE_MS = 60 * 1000;

const CLOSING_TOLERANCE_DAYS = 7;


export function backoffUntil(now: Date, failures: number, errorCode?:string|null) {
  const attempt=Number.isFinite(failures)?Math.max(1,Math.floor(failures)):1;
  const exponent=Math.min(attempt-1,8);
  const minutes=errorCode==='REGION_BLOCKED'||errorCode==='NOT_FOUND'
    ? Math.min(60*2**exponent,360)
    : errorCode==='RATE_LIMITED'?Math.min(15*2**exponent,60)
    : Math.min(5*2**exponent,30);
  return new Date(now.getTime() + minutes * MINUTE_MS);
}

export function isQuoteDue(
  symbol: { lastSuccessAt: Date | null; nextAttemptAt: Date | null; instrumentType?: string;lastAttemptAt?:Date|null;failureCount?:number;lastErrorCode?:string|null },
  now: Date,
) {
  if (symbol.nextAttemptAt) {
    // Existing rows may still carry the former hour-long transient backoff.
    // Re-evaluate the policy without rewriting user or quote records on reads.
    const policy=symbol.lastAttemptAt&&symbol.failureCount
      ? backoffUntil(symbol.lastAttemptAt,symbol.failureCount,symbol.lastErrorCode) : null;
    const retryAt=policy?Math.min(+symbol.nextAttemptAt,+policy):+symbol.nextAttemptAt;
    if(retryAt>+now)return false;
  }

  const interval = symbol.instrumentType === "FIAT" ? REFERENCE_QUOTE_DUE_AFTER_MS : QUOTE_DUE_AFTER_MS;
  return !symbol.lastSuccessAt || now.getTime() - symbol.lastSuccessAt.getTime() >= interval;
}


export function isHistoryDue(
  symbol: { historySyncedUntil: Date | null; historyAttemptedAt: Date | null; historyError: string | null },
  currentMonth: Date,
  now: Date,
) {
  const previousMonth = addMonths(currentMonth, -1);

  if (symbol.historySyncedUntil && symbol.historySyncedUntil >= previousMonth) {
    return false;
  }

  return !(
    symbol.historyError &&
    symbol.historyAttemptedAt &&
    now.getTime() - symbol.historyAttemptedAt.getTime() < HISTORY_RETRY_AFTER_MS
  );
}


export function missingClosingMonths({
  currentMonth,
  syncedUntil,
  closingDays,
}: {
  currentMonth: Date;
  syncedUntil: Date | null;
  closingDays: Map<string, string>;
}) {
  const windowStart = addMonths(currentMonth, -HISTORY_BACKFILL_MONTHS);
  let month = syncedUntil && syncedUntil >= windowStart ? addMonths(syncedUntil, 1) : windowStart;
  const missing: string[] = [];

  while (month < currentMonth) {
    const key = toDateKey(month).slice(0, 7);
    const lastDay = lastDayOf(month);
    const threshold = toDateKey(new Date(lastDay.getTime() - (CLOSING_TOLERANCE_DAYS - 1) * 24 * 60 * 60 * 1000));
    const latest = closingDays.get(key);

    if (!latest || latest < threshold) {
      missing.push(key);
    }

    month = addMonths(month, 1);
  }

  return missing;
}
