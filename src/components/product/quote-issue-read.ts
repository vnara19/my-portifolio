/** Remember the inspected run, without changing its recorded success or failure. */
export const quoteIssueStorageKey=(scope:string)=>`quotes:inspected-run:${scope}`;
const EVENT = "quotes:issue-read";
const inspected=new Map<string,string>();

export function readInspectedQuoteRun(scope:string) {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(quoteIssueStorageKey(scope)) ?? inspected.get(scope) ?? null; } catch { return inspected.get(scope)??null; }
}

export function inspectQuoteRun(runId: string,scope:string) {
  if (readInspectedQuoteRun(scope) === runId) return;
  inspected.set(scope,runId);
  try { window.localStorage.setItem(quoteIssueStorageKey(scope), runId); } catch { /* In-memory acknowledgement still works. */ }
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeInspectedQuoteRun(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function serverInspectedQuoteRun() { return null; }

export function hasUnreadQuoteIssue(hasIssues: boolean, runId: string | null, inspectedId: string | null, onQuotesPage: boolean) {
  return hasIssues && runId !== null && runId !== inspectedId && !onQuotesPage;
}
