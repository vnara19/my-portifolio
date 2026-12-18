"use client";
import { useEffect } from "react";
import { authClient } from "./auth-client";
const DAY = 24 * 60 * 60 * 1000;
const KEY = "portfolio:session-refresh-at";
let lastAttempt = 0;
/** Renew the HttpOnly cookie on a visible return, at most daily; no background polling. */
export function usePersistentSession() {
  useEffect(() => {
    try {
      const saved = Number(sessionStorage.getItem(KEY));
      if (Number.isFinite(saved) && saved <= Date.now()) lastAttempt = Math.max(lastAttempt, saved);
    } catch { /* Storage restrictions must not prevent session renewal. */ }
    const record = (time: number) => {
      lastAttempt = time;
      try { sessionStorage.setItem(KEY, String(time)); } catch { /* In-memory throttling remains available. */ }
    };
    const refresh = () => {
      const now = Date.now();
      if (document.visibilityState !== "visible" || now - lastAttempt < DAY) return;
      record(now);
      void authClient.getSession().then(result => {
        if (result.error) record(Date.now() - DAY + 60 * 60 * 1000);
      }).catch(() => record(Date.now() - DAY + 60 * 60 * 1000));
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
}
