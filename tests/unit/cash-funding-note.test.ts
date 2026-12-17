import assert from "node:assert/strict";
import { test } from "node:test";
import { cashFundingNote } from "@/modules/portfolio/domain/cash-funding-note";
test("funding notes identify the linked purchase without replacing fixed-income names", () => {
  assert.equal(cashFundingNote({ name: "Bitcoin", assetType: "crypto", quoteSymbol: "BTC-USD" }), "BTC");
  assert.equal(cashFundingNote({ name: "UBS MSCI World", ticker: "UETW", quoteSymbol: "UETW.DE" }), "UETW");
  assert.equal(cashFundingNote({ name: "Tesouro Direto IPCA 2035", assetType: "treasury", ticker: "IPCA" }), "Tesouro Direto IPCA 2035");
  assert.equal(cashFundingNote({ name: "CDB Bank 2028", assetType: "cdb", ticker: "CDI" }), "CDB Bank 2028");
  assert.equal(cashFundingNote({ name: "Manual fund" }), "Manual fund");
});
