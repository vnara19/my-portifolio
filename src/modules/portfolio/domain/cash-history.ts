import { cashDecimal, type CashCurrency } from "./cash-ledger";
/** External funding totals only. FX legs and investment income are not deposits. */
export function cashHistoryTotals(rows: readonly { currency: CashCurrency; kind: string; amount: string }[], currency: CashCurrency) {
  let deposits = cashDecimal("0"), withdrawals = cashDecimal("0");
  for (const row of rows) if (row.currency === currency) {
    if (row.kind === "DEPOSIT") deposits = deposits.plus(row.amount);
    if (row.kind === "WITHDRAWAL") withdrawals = withdrawals.plus(cashDecimal(row.amount).abs());
  }
  return { currency, deposits, withdrawals };
}
