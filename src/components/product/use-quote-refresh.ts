"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import {
  getQuoteRefreshServerState,
  getQuoteRefreshState,
  refreshUnlessEditing,
  subscribeQuoteRefresh,
  subscribeQuoteDataChanged,
} from "@/components/product/quote-refresh-client";
import type { QuoteRefreshSummary } from "@/modules/quotes/domain/quote-refresh";
import { useAppLocale, useT } from "@/lib/i18n/provider";
import { describeRefreshTime } from "@/modules/quotes/presentation/refresh-time";

const CLOCK_STEP_MS = 15_000;


export function useQuoteRefresh(serverSummary: QuoteRefreshSummary | null) {
  const locale = useAppLocale();
  const tr = useT();
  const router = useRouter();
  const client = useSyncExternalStore(subscribeQuoteRefresh, getQuoteRefreshState, getQuoteRefreshServerState);
  const now = useClock();
  const summary = newestSummary(serverSummary, client.summary);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  // Quote requests outlive navigation/HMR. Never dispatch into a disposed router.
  const onDataChanged = useCallback(() => refreshUnlessEditing(() => { if (mounted.current) router.refresh(); }), [router]);
  useEffect(() => subscribeQuoteDataChanged(onDataChanged), [onDataChanged]);

  const time = summary?.lastUpdatedAt && now !== null ? describeRefreshTime(summary.lastUpdatedAt, now, locale) : null;
  const lastRun = summary?.lastRun ?? null;
  const failedSymbols = lastRun?.failures.map((failure) => failure.symbol) ?? [];
  const hasIssues = failedSymbols.length > 0 || lastRun?.status === "FAILED";
  const issueText = hasIssues
    ? failedSymbols.length > 0
      ? tr("Last attempt failed: {0}", {0: failedSymbols.join(", ")})
      : tr("The last attempt failed")
    : null;

  return { client, now, summary, time, lastRun, hasIssues, issueText, onDataChanged };
}

function newestSummary(server: QuoteRefreshSummary | null, client: QuoteRefreshSummary | null) {
  if (!server) {
    return client;
  }

  if (!client) {
    return server;
  }

  return client.generatedAt > server.generatedAt ? client : server;
}

function subscribeClock(callback: () => void) {
  const timer = window.setInterval(callback, CLOCK_STEP_MS);
  return () => window.clearInterval(timer);
}

function readClock() {
  return Math.floor(Date.now() / CLOCK_STEP_MS) * CLOCK_STEP_MS;
}

function readServerClock() {
  return null;
}


function useClock() {
  return useSyncExternalStore(subscribeClock, readClock, readServerClock);
}
