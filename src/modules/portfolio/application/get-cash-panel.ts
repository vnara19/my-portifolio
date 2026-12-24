import { getCashFx } from "./cash-valuation";
import { fixedIncomeCashLabel } from "../domain/cash-funding-note";
import { getCashState, cashSchemaAvailable } from "./cash";
import { getUserDb } from "@/lib/user-db";
import { editableCashMovement, type EditableCashMovement } from "./cash-editing";
import { CASH_CURRENCIES, replayCash, type CashCurrency } from "../domain/cash-ledger";
import { editableDividend } from "./dividends";
import type { EditableDividend, DividendAsset, DividendPayment } from "../domain/dividends";

export type CashRow = { id: string; day: string; currency: CashCurrency; amount: string; balance: string; note?: string | null; label: string; kind: string; edit: EditableCashMovement | null; sourceTransactionId: string | null; asset?: DividendAsset; dividend: EditableDividend | null; payment: DividendPayment };
export type CashHoldingMovement = { id: string; day: string; currency: CashCurrency; amount: string; balance: string; label: string; note: string | null };
export type CashPanelData = { ratesBrl?: { USD: number | null; EUR: number | null }; holdingMovements?: CashHoldingMovement[]; tradeBalances?: Record<string, { currency: CashCurrency; balance: string }>; available: boolean; balances: { currency: CashCurrency; amount: string }[]; rows: CashRow[] };
export async function getCashPanel(on = new Date().toISOString().slice(0, 10)): Promise<CashPanelData> {
  const state = await getCashState();
  if (!state) { const db = await getUserDb(); return { available: Boolean(db && await cashSchemaAvailable(db)), balances: [], rows: [] }; }
  const replay = replayCash(state.legs, on);
  const fx = await getCashFx();
  const labels = new Map<string, string>();
  const records = new Map<string, Pick<CashRow, "kind" | "note" | "edit" | "sourceTransactionId" | "asset" | "dividend" | "payment">>();
  const sources = new Map(state.sources.map(row => [row.id, row]));
  for (const row of state.movements) {
    const source = row.sourceTransactionId ? sources.get(row.sourceTransactionId) : null;
    const held = source?.position.asset;
    const asset: DividendAsset | undefined = held && row.assetId ? { id: row.assetId, name: row.kind === "COUPON" || row.kind === "REDEMPTION" ? fixedIncomeCashLabel(held) : held.name, symbol: held.ticker ?? held.name, currency: held.baseCurrency === "EUR" ? "EUR" : held.baseCurrency === "USD" ? "USD" : "BRL", assetType: held.assetType, quoteSymbol: held.quoteSymbol } : undefined;
    const label = { TAX_FEE: "Taxes and Fees", DEPOSIT: "Deposit", WITHDRAWAL: "Withdrawal", EXCHANGE: "Currency exchange", COUPON: "Coupon received", REDEMPTION: "Redemption received", DIVIDEND: "Dividend" }[row.kind] ?? row.kind;
    const record = { kind: row.kind, note: row.note, edit: editableCashMovement(row), sourceTransactionId: row.sourceTransactionId, asset, dividend: editableDividend(row, source?.note ?? null), payment: { kind: row.kind, day: row.occurredOn.toISOString().slice(0, 10), currency: row.currency as CashCurrency, amount: row.amount.toFixed(), fxBrl: row.fxBrl.toFixed(), usdRateBrl: row.usdRateBrl?.toFixed() ?? null, eurRateBrl: row.eurRateBrl?.toFixed() ?? null } };
    for (const suffix of ["", ":out", ":in", ":fee"]) { labels.set(`cash:${row.id}${suffix}`, suffix === ":fee" ? "Exchange fee" : label); records.set(`cash:${row.id}${suffix}`, record); }
  }
  // Trades still determine spendable balances; the Cash list contains only
  // explicit money movements, while security trades stay in Transactions.
  return { available: true, ratesBrl: { USD: fx("USD", "BRL", on), EUR: fx("EUR", "BRL", on) }, holdingMovements: replay.rows.map(row => {
    const source = sources.get(row.id);
    return { id: row.id, day: row.day, currency: row.currency, amount: row.amount, balance: row.balance,
      label: labels.get(row.id) ?? (source?.kind === "WITHDRAWAL" ? "Sell" : "Buy"),
      note: records.get(row.id)?.note ?? (source ? source.position.asset.ticker ?? source.position.asset.name : null) };
  }).reverse(), tradeBalances: Object.fromEntries(replay.rows.filter(row => !labels.has(row.id)).map(row => [row.id, { currency: row.currency, balance: row.balance }])), balances: CASH_CURRENCIES.filter(currency=>replay.balances.has(currency)).map(currency=>({currency,amount:replay.balances.get(currency)!.toFixed()})), rows: replay.rows.filter(row => labels.has(row.id)).map(row => ({ id: row.id, day: row.day, currency: row.currency, amount: row.amount, balance: row.balance, label: labels.get(row.id)!, ...records.get(row.id)! })).reverse() };
}
