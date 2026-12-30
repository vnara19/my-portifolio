"use client";
import { useT } from "@/lib/i18n/provider";


import { QuoteStatusLink } from "./quote-status-link";

import { useCallback,useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { hasUnreadQuoteIssue, inspectQuoteRun, readInspectedQuoteRun, serverInspectedQuoteRun, subscribeInspectedQuoteRun } from "@/components/product/quote-issue-read";

import { QUOTE_OPEN_CHECK_INTERVAL_MS, runOpenCheck } from "@/components/product/quote-refresh-client";
import { compactRefreshAge } from "@/modules/quotes/presentation/refresh-time";
import { useQuoteRefresh } from "@/components/product/use-quote-refresh";
import type { QuoteRefreshSummary } from "@/modules/quotes/domain/quote-refresh";



export function QuoteRefreshIndicator({ summary: serverSummary,scope }: { scope:string;summary: QuoteRefreshSummary | null }) {
 const tr = useT();

  const { client, now, summary, time, hasIssues, onDataChanged } = useQuoteRefresh(serverSummary);

  const pathname = usePathname();
  const onQuotesPage = pathname === "/posicoes/cotacoes";
  const runId = summary?.lastRun?.id ?? null;
  const inspectedId = useSyncExternalStore(subscribeInspectedQuoteRun, useCallback(()=>readInspectedQuoteRun(scope),[scope]), serverInspectedQuoteRun);
  const unreadIssue = hasUnreadQuoteIssue(hasIssues, runId, inspectedId, onQuotesPage);

  useEffect(() => {
    if (onQuotesPage && runId && hasIssues) inspectQuoteRun(runId,scope);
  }, [onQuotesPage, runId, hasIssues,scope]);

  useEffect(() => {
    runOpenCheck(onDataChanged, serverSummary);

    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") {
        runOpenCheck(onDataChanged);
      }
    };


    const timer = window.setInterval(checkWhenVisible, QUOTE_OPEN_CHECK_INTERVAL_MS);

    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [onDataChanged, serverSummary]);

  const shortLabel = summary?.lastUpdatedAt && now !== null ? compactRefreshAge(summary.lastUpdatedAt, now) : "—";
  const description = [tr("Quotes"), time?.absolute].filter(Boolean).join(" · ");
  return <QuoteStatusLink label={shortLabel} description={description} unreadIssue={unreadIssue} checking={client.running}/>;
}
