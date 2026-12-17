import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { dividendNotifications, dividendReceiptId } from "@/modules/portfolio/domain/dividend-notifications";
test("dividend notifications are owner-scoped, stable and group declared components without crediting cash", () => {
  const row = { assetId: "asset", name: "Asset", day: "2026-12-17", currency: "USD", amount: "10" };
  const input = [row, { ...row, amount: "2.5" }, { ...row, day: "2026-12-18" }];
  const before = structuredClone(input), results = dividendNotifications(input,"owner",[],"2026-12-17");
  assert.equal(results.length, 1); assert.equal(results[0].expectedAmount,"12.5");
  assert.ok(z.string().uuid().safeParse(results[0].requestId).success);
  assert.equal(results[0].requestId, dividendReceiptId("owner","asset","2026-12-17","USD"));
  assert.notEqual(results[0].requestId, dividendReceiptId("other","asset","2026-12-17","USD"));
  assert.deepEqual(input,before);
  assert.equal(dividendNotifications(input,"restored-owner",[{ sourceKey:"dividend:restored", assetId:"asset", occurredOn:new Date("2026-12-18"), scheduledOn:new Date("2026-12-17") }],"2026-12-17").length,0,"Restored receipts keep the original scheduled payment even when the owner, asset identity or actual received date changes.");
  assert.equal(dividendNotifications(input,"owner",[{ sourceKey: results[0].key, assetId:"asset", occurredOn:new Date("2026-12-18") }],"2026-12-17").length,0,"Adjusted received dates retain the stable confirmation identity.");
  assert.equal(dividendNotifications(input,"owner",[{ sourceKey: "dividend:manual", assetId:"asset", occurredOn:new Date("2026-12-17") }],"2026-12-17").length,0,"Manual receipts on the same payment date suppress duplicate suggestions.");
});

test("a declared foreign-currency payout remains visible for actual net receipt in an enabled currency", () => {
  const result = dividendNotifications([{ assetId:"asset", name:"Asset", day:"2026-12-17", currency:"CHF", amount:"3.5" }],"owner",[],"2026-12-17");
  assert.equal(result[0].currency,"CHF"); assert.equal(result[0].expectedAmount,"3.5");
});
test("provider event identity prevents a second confirmation after a payment-date revision", () => {
  const row = { id:"provider-event", assetId:"asset", name:"Asset", day:"2026-12-17", currency:"USD", amount:"3" };
  const first = dividendNotifications([row,row],"owner",[],"2026-12-17");
  assert.equal(first[0].expectedAmount,"3","Duplicate provider events cannot double the estimate.");
  assert.equal(dividendNotifications([{...row,day:"2026-12-18"}],"owner",[{sourceKey:first[0].key,assetId:"asset",occurredOn:new Date("2026-12-17")}],"2026-12-18").length,0);
});
