/** One transaction has one PostgreSQL connection. Pool reads may run concurrently. */
export async function databaseReads<T extends readonly unknown[]>(
  reader: object,
  tasks: { [K in keyof T]: () => PromiseLike<T[K]> },
): Promise<T> {
  if ('$transaction' in reader) return Promise.all(tasks.map(task => task())) as unknown as Promise<T>;
  const results: unknown[] = [];
  for (const task of tasks) results.push(await task());
  return results as unknown as T;
}
