"use client";
import { useT } from "@/lib/i18n/provider";


import Link from "next/link";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { hasUnreadQuoteIssue, inspectQuoteRun, readInspectedQuoteRun, serverInspectedQuoteRun, subscribeInspectedQuoteRun } from "@/components/product/quote-issue-read";

import { QUOTE_OPEN_CHECK_INTERVAL_MS, runOpenCheck } from "@/components/product/quote-refresh-client";
import { useQuoteRefresh } from "@/components/product/use-quote-refresh";
import { cn } from "@/lib/utils";
import type { QuoteRefreshSummary } from "@/modules/quotes/domain/quote-refresh";



export function QuoteRefreshIndicator({ summary: serverSummary }: { summary: QuoteRefreshSummary | null }) {
 const tr = useT();

  const { client, summary, time, hasIssues, issueText, onDataChanged } = useQuoteRefresh(serverSummary);

  const pathname = usePathname();
  const onQuotesPage = pathname === "/posicoes/cotacoes";
  const runId = summary?.lastRun?.id ?? null;
  const inspectedId = useSyncExternalStore(subscribeInspectedQuoteRun, readInspectedQuoteRun, serverInspectedQuoteRun);
  const unreadIssue = hasUnreadQuoteIssue(hasIssues, runId, inspectedId, onQuotesPage);

  useEffect(() => {
    if (onQuotesPage && runId && hasIssues) inspectQuoteRun(runId);
  }, [onQuotesPage, runId, hasIssues]);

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

  const longLabel = client.running ? tr("Checking quotes…") : time?.long ?? (summary?.lastUpdatedAt ? null : tr("Quotes not updated yet"));
  const shortLabel = client.running ? tr("Checking…") : time?.short ?? (summary?.lastUpdatedAt ? null : "—");
  const title = [time ? tr("Quotes last updated on {0}", {0:time.absolute}) : null, issueText]
    .filter(Boolean)
    .join(". ");

  return (
    <>
    <Link prefetch={false}
      href="/posicoes/cotacoes"
      data-testid="quote-refresh"
      title={title || undefined}
      aria-label={[longLabel ?? tr("Quotes"), issueText].filter(Boolean).join(". ")}
      className="relative flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-card/70 px-1 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary md:px-3"
    >
      <span
        className={cn(
          "hidden text-[11px] whitespace-nowrap text-muted-foreground tabular-nums md:inline",
          longLabel === null && "invisible",
        )}
      >
        {longLabel ?? tr("Updated 10 min ago")}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "text-[9px] leading-none font-medium whitespace-nowrap text-muted-foreground tabular-nums md:hidden",
          shortLabel === null && "invisible",
        )}
      >
        {shortLabel ?? tr("10 min")}
      </span>
      {unreadIssue ? (
        <span
          aria-hidden="true"
          data-testid="quote-refresh-issue"
          className="absolute top-1 right-1 size-1.5 rounded-full bg-destructive ring-2 ring-card"
        />
      ) : null}
    </Link>
    </>
  );
}
