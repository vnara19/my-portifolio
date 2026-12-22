
/** Opening checks due quotes for current holdings; scheduled jobs remain responsible for unattended updates and history. */
import { appToasts, showAppToast } from "@/components/product/app-toaster";
import { hasPendingChanges } from "@/components/product/unsaved-changes";
import type { MonthRolloverOutcome, OpenCheckResponse } from "@/modules/portfolio/domain/month-rollover";
import { providerLabel, type QuoteRefreshRunView, type QuoteRefreshSummary } from "@/modules/quotes/domain/quote-refresh";


export type PendingRollover = { latestMonth: string; months: string[] };

export type QuoteRefreshClientState = {
  running: boolean;
  summary: QuoteRefreshSummary | null;

  pendingRollover: PendingRollover | null;

  rollingOver: boolean;
};

const SERVER_STATE: QuoteRefreshClientState = { running: false, summary: null, pendingRollover: null, rollingOver: false };
// The route permits 300 seconds, including Treasury history downloads and
// month rollover. Allow its full budget plus network transit before aborting.
export const QUOTE_OPEN_CHECK_TIMEOUT_MS = 310 * 1000;

export const QUOTE_OPEN_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const RUN_NOTICE_ID = "quotes-update";
const ANNOUNCED_RUN_KEY = "quotes:announced-run";

let state: QuoteRefreshClientState = SERVER_STATE;
let lastOpenCheckAt: number | null = null;
let refreshQueued = false;


let seen: Pick<QuoteRefreshSummary, "lastUpdatedAt"> & { lastRunId: string | null } | null = null;
const listeners = new Set<() => void>();
const dataChangeListeners = new Set<() => void>();
const runListeners = new Set<(run: QuoteRefreshRunView) => void>();

export function subscribeQuoteRefresh(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A request may finish on another route; notify current mounted consumers. */
export function subscribeQuoteDataChanged(listener: () => void) {
  dataChangeListeners.add(listener);
  return () => { dataChangeListeners.delete(listener); };
}

export function getQuoteRefreshState() {
  return state;
}

export function getQuoteRefreshServerState() {
  return SERVER_STATE;
}


export function subscribeQuoteRunFinished(listener: (run: QuoteRefreshRunView) => void) {
  runListeners.add(listener);
  return () => {
    runListeners.delete(listener);
  };
}

function setState(patch: Partial<QuoteRefreshClientState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}


export function runOpenCheck(onDataChanged: () => void, serverSummary: QuoteRefreshSummary | null = null) {
  seen ??= serverSummary
    ? { lastUpdatedAt: serverSummary.lastUpdatedAt, lastRunId: serverSummary.lastRun?.id ?? null }
    : null;

  if (state.running) {
    return;
  }

  if (lastOpenCheckAt !== null && Date.now() - lastOpenCheckAt < QUOTE_OPEN_CHECK_INTERVAL_MS) {
    return;
  }

  lastOpenCheckAt = Date.now();
  void execute(onDataChanged);
}


export function refreshUnlessEditing(refresh: () => void) {
  if (hasPendingChanges() || refreshQueued) {
    return;
  }

  refreshQueued = true;
  queueMicrotask(() => {
    refreshQueued = false;
    refresh();
  });
}

async function execute(onDataChanged: () => void) {
  setState({ running: true });

  try {
    const response = await fetch("/api/quotes/open-check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(QUOTE_OPEN_CHECK_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = (await response.json()) as OpenCheckResponse;
    appToasts.close("quotes-unreachable");
    const quotesChanged = (payload.summary ? noteSummary(payload.summary) : false) || payload.quotesChanged === true || payload.fixedIncomeChanged === true;

    if (payload.summary) {
      setState({ summary: payload.summary });
    }

    if (payload.rollover) {
      setState({ pendingRollover: null });
      announceRollover(payload.rollover);
    }

    const lastRun = payload.summary?.lastRun ?? null;

    if (lastRun) {
      announceRun(lastRun);
    }

    if (
      payload.rollover.state === "created" ||
      payload.rollover.state === "started" ||
      payload.targetPlan === "created" ||
      quotesChanged
    ) {
      if (dataChangeListeners.size) dataChangeListeners.forEach(listener => listener());
      else onDataChanged();
    }
  } catch (error) {
    console.warn("Opening quote check failed", { reason: error instanceof Error ? error.message : "Unknown error" });
    const timedOut = error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name);
    // Replace the previous notice rather than stacking notifications.
    showAppToast({
      id: "quotes-unreachable",
      tone: "error",
      timeout: 10_000,
      title: "Could not check the quotes",
      description: timedOut
        ? "The quote check exceeded its time limit. Existing values are kept; it will retry on the next check."
        : "The quote check could not finish. Existing values are kept; it will retry on the next check.",
    });
  } finally {
    setState({ running: false });
  }
}


function noteSummary(summary: QuoteRefreshSummary) {
  const previous = seen;
  const lastRunId = summary.lastRun?.id ?? null;
  seen = { lastUpdatedAt: summary.lastUpdatedAt, lastRunId };

  if (!previous) {
    return false;
  }

  if (summary.lastRun && lastRunId !== previous.lastRunId) {
    const run = summary.lastRun;
    runListeners.forEach((listener) => listener(run));
  }

  return summary.lastUpdatedAt !== previous.lastUpdatedAt;
}

/** Month creation is automatic and silent; only an actual failure needs attention. */
function announceRollover(outcome: MonthRolloverOutcome) {
  if (outcome.state === "unavailable") {
    showAppToast({ tone: "error", timeout: 10_000, title: "Could not update the reporting month", description: outcome.message });
  }
}


function announceRun(run: QuoteRefreshRunView) {
  if (run.status === "RUNNING") return;
  if (run.failures.length === 0 && run.status !== "FAILED") {
    appToasts.close(RUN_NOTICE_ID);
    return;
  }
  if (wasAnnounced(run.id)) {
    return;
  }

  appToasts.close(RUN_NOTICE_ID);
  markAnnounced(run.id);

  if (run.failures.length > 0) {
    const [first] = run.failures;
    showAppToast({
      id: RUN_NOTICE_ID,
      tone: "error",
      timeout: 10_000,
      title:
        run.failures.length === 1
          ? `Quote for ${first.symbol} not updated`
          : `${run.failures.length} quotes not updated`,
      description:
        run.succeeded > 0
          ? `The other ${run.succeeded} were updated. ${run.failures.length === 1 ? "This asset keeps" : "These assets keep"} the previous value.`
          : `${run.failures.length === 1 ? "The asset keeps" : "The assets keep"} the previous value.`,
      data: {
        items: run.failures.map((failure) => ({
          label: failure.symbol,
          detail: failure.assets.length > 0 ? failure.assets.join(", ") : undefined,
          reason: `${providerLabel(failure.provider)}: ${failure.errorMessage}`,
        })),
      },
    });
    return;
  }

  if (run.status === "FAILED") {
    showAppToast({
      id: RUN_NOTICE_ID,
      tone: "error",
      timeout: 10_000,
      title: "Could not update quotes",
      description: run.errorMessage ?? "The update failed before contacting providers.",
    });
    return;
  }
}

function wasAnnounced(runId: string) {
  try {
    return window.localStorage.getItem(ANNOUNCED_RUN_KEY) === runId;
  } catch {
    return false;
  }
}

function markAnnounced(runId: string) {
  try {
    window.localStorage.setItem(ANNOUNCED_RUN_KEY, runId);
  } catch {

  }
}
