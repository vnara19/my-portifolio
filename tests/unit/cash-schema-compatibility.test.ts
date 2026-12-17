import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "@/generated/prisma/client";
import { cashEnabled, cashSchemaAvailable } from "@/modules/portfolio/application/cash";
test("a stale development client without the new delegate cannot crash portfolio reads", async () => {
  const legacy = {} as Prisma.TransactionClient;
  assert.equal(await cashSchemaAvailable(legacy), false);
  assert.equal(await cashEnabled(legacy), false);
});
