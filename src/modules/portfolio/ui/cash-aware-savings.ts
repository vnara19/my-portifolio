"use client";
import { cashAwareAction } from "./cash-aware-actions";
import { createSavingsAction as create, changeSavingsAction as change } from "@/app/actions/savings";
export * from "@/app/actions/savings";
export async function createSavingsAction(input: unknown) { return cashAwareAction(create, input); }
export async function changeSavingsAction(input: unknown) { return cashAwareAction(change, input); }
