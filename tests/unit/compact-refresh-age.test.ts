import assert from "node:assert/strict";
import test from "node:test";
import { compactRefreshAge } from "../../src/modules/quotes/presentation/refresh-time";

test("header quote age stays numeric with a one-minute minimum", () => {
  const timestamp = "2026-12-21T12:00:00Z";
  const start = Date.parse(timestamp);
  for (const seconds of [-15, 0, 30, 59, 60]) assert.equal(compactRefreshAge(timestamp, start + seconds * 1000), "1 min");
  assert.equal(compactRefreshAge(timestamp, start + 5 * 60_000), "5 min");
  assert.equal(compactRefreshAge(timestamp, start + 3_600_000), "1 h");
  assert.equal(compactRefreshAge(timestamp, start + 86_400_000), "1 d");
});
