import { getCashState, cashSchemaAvailable } from "./cash";
import { getUserDb } from "@/lib/user-db";
import { editableCashMovement, type EditableCashMovement } from "./cash-editing";
import { replayCash, type CashCurrency } from "../domain/cash-ledger";

export type CashPanelData = { available: boolean; balances: { currency: CashCurrency; amount: string }[]; rows: { id: string; day: string; currency: CashCurrency; amount: string; balance: string; label: string; kind: string; edit: EditableCashMovement | null }[] };
export async function getCashPanel(on = new Date().toISOString().slice(0, 10)): Promise<CashPanelData> {
  const state = await getCashState();
  if (!state) { const db = await getUserDb(); return { available: Boolean(db && await cashSchemaAvailable(db)), balances: [], rows: [] }; }
  const replay = replayCash(state.legs, on);
  const labels = new Map<string, string>();
  const records = new Map<string, { kind: string; edit: EditableCashMovement | null }>();
  for (const row of state.movements) {
    const label = { DEPOSIT: "Deposit", WITHDRAWAL: "Withdrawal", EXCHANGE: "Currency exchange", COUPON: "Coupon received", REDEMPTION: "Redemption received" }[row.kind] ?? row.kind;
    for (const suffix of ["", ":out", ":in", ":fee"]) { labels.set(`cash:${row.id}${suffix}`, suffix === ":fee" ? "Exchange fee" : label); records.set(`cash:${row.id}${suffix}`, { kind: row.kind, edit: editableCashMovement(row) }); }
  }
  // Trades still determine spendable balances; the Cash list contains only
  // explicit money movements, while security trades stay in Transactions.
  return { available: true, balances: [...replay.balances].map(([currency, amount]) => ({ currency, amount: amount.toFixed() })), rows: replay.rows.filter(row => labels.has(row.id)).map(row => ({ id: row.id, day: row.day, currency: row.currency, amount: row.amount, balance: row.balance, label: labels.get(row.id)!, ...records.get(row.id)! })).reverse() };
}
