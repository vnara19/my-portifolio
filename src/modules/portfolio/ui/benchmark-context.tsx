"use client";
import { createContext, useContext, type ReactNode } from "react";
import { BENCHMARK_LABELS, type BenchmarkId } from "../domain/benchmark";
const Context = createContext<BenchmarkId>("SP500");
export function BenchmarkProvider({ value, children }: { value: BenchmarkId; children: ReactNode }) { return <Context value={value}>{children}</Context>; }
export const useBenchmark = () => useContext(Context);
export const useBenchmarkLabel = () => BENCHMARK_LABELS[useBenchmark()];
