"use client";
import { addPositionAction as addPosition, addTransactionAction as addTransaction, type EditActionResult } from "@/app/actions/edit-month";
import { saveCashMovementAction } from "@/app/actions/cash";
import { requestCurrencyActivation } from "./currency-activation-dialog";
import { requestCashFunding } from "./cash-funding-dialog";
export * from "@/app/actions/edit-month";

/** The first attempt rolls back completely. Only explicit confirmation authorizes
 * a second atomic deposit-plus-purchase attempt, with the exact dated shortfall.
 */
export async function cashAwareAction(action: (input: unknown) => Promise<EditActionResult>, input: unknown): Promise<EditActionResult> {
  let result = await action(input);
  for (let attempt = 0; attempt < 3 && !result.ok && result.currencyRequest; attempt++) {
    if (!await requestCurrencyActivation(result.currencyRequest)) return result;
    result = await action(input);
  }
  if (!result.ok && result.cashRequest) {
    const permission = await requestCashFunding(result.cashRequest);
    // The user explicitly saved a standalone conversion; retain the original
    // purchase validation message (including quote-expiry recovery) on retry.
    if (permission && "retry" in permission) return action(input);
    if (permission) return action({ ...(input as object), cashFunding: permission });
  }
  return result;
}
export async function addPositionAction(input: unknown): Promise<EditActionResult> {
  const data = input as { addition?: { newAsset?: { cashAccount?: boolean; kind?: string; appliedOn?: string }; value?: string } };
  if (data.addition?.newAsset?.cashAccount) {
    const asset = data.addition.newAsset;
    return saveCashMovementAction({ kind: "DEPOSIT", date: asset.appliedOn, currency: asset.kind === "brl-cash" ? "BRL" : asset.kind === "eur-balance" ? "EUR" : "USD", amount: data.addition.value?.replace(",", "."), requestId: crypto.randomUUID() });
  }
  return cashAwareAction(addPosition, input);
}
export async function addTransactionAction(input: unknown) { return cashAwareAction(addTransaction, input); }
