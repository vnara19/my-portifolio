/** One exchange has several native balance legs but is one user transaction. */
export function transactionCashRows<T extends { kind: string; id: string }>(rows: readonly T[]): T[] {
  return rows.filter(row => row.kind !== "EXCHANGE" || row.id.endsWith(":out"));
}

/** An expanded holding shows only its own account's trades, never linked cash receipts. */
export function assetTradeTransactions<T extends {id:string;assetId?:string;accountId:string;kind:string;automatic?:boolean;note:string|null}>(transactions:readonly T[],assetId:string,accountId?:string,receiptIds:ReadonlySet<string>=new Set()):T[] {
  return transactions.filter(entry=>entry.assetId===assetId&&(!accountId||entry.accountId===accountId)&&
    !entry.automatic&&!receiptIds.has(entry.id)&&!entry.note?.startsWith("Cash redemption: ")&&
    (entry.kind==="CONTRIBUTION"||entry.kind==="WITHDRAWAL"||entry.note?.startsWith("Stock split: ")));
}

/** Cash-paid income shares the income tab; deposits and redemptions do not. */
export function isCashIncome(kind:string){return kind==="DIVIDEND"||kind==="COUPON";}
