export type MonthlyReturns = Readonly<Record<string, number | null>>;

/** Tab-memory snapshots only. Account/currency keys prevent cross-account display leaks.
 * Undefined means loading; an explicit null return means genuinely unavailable. */
export function createMonthReturnCache(limit = 6) {
  const values = new Map<string, MonthlyReturns>();
  const listeners = new Set<() => void>();
  return {
    read: (key: string) => values.get(key) ?? null,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    write(key: string, returns: MonthlyReturns) {
      const previous = values.get(key);
      if (previous && JSON.stringify(previous) === JSON.stringify(returns)) return;
      values.delete(key);
      values.set(key, Object.freeze({ ...returns }));
      while (values.size > limit) values.delete(values.keys().next().value!);
      listeners.forEach(listener => listener());
    },
  };
}
