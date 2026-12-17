import { CASH_CURRENCIES, type CashCurrency } from "./cash-ledger";
export type CurrencySettings = { enabled: CashCurrency[]; locked: CashCurrency[] };
export class CurrencyRequiredError extends Error {
  constructor(public readonly currency: CashCurrency) { super(`Enable ${currency} before recording this transaction.`); this.name = "CurrencyRequiredError"; }
}
export function parseEnabledCurrencies(input: unknown): CashCurrency[] | null {
  if (!Array.isArray(input) || !input.length || input.length > CASH_CURRENCIES.length || input.some(code => !CASH_CURRENCIES.includes(code))) return null;
  return CASH_CURRENCIES.filter(code => input.includes(code));
}
export function assetCashCurrency(base: string, type: string | null): CashCurrency | null {
  if (type === "crypto" || base === "BTC" || base === "Altcoins") return "USD";
  return CASH_CURRENCIES.find(code => code === base) ?? null;
}
export function validateCurrencySelection(selected: CashCurrency[], locked: CashCurrency[]) {
  const missing = locked.find(code => !selected.includes(code));
  if (missing) throw new Error(`${missing} cannot be disabled while it is the main currency or has assets, cash or transaction history.`);
}
