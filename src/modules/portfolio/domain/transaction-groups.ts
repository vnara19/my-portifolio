/** One exchange has several native balance legs but is one user transaction. */
export function transactionCashRows<T extends { kind: string; id: string }>(rows: readonly T[]): T[] {
  return rows.filter(row => row.kind !== "EXCHANGE" || row.id.endsWith(":out"));
}
