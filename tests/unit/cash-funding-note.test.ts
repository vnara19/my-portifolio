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
test("CDB funding notes retain only maturity in day/month/year format", () => {
  assert.equal(cashFundingNote({ name: "CDB Omni 108% CDI · 2028-05-05 · 2025-05-05", assetType: "cdb", maturityDate: "2028-05-05" }), "CDB Omni 108% CDI · 05/05/2028");
});
test("bond cash labels remove security identifiers and purchase dates", () => {
  assert.equal(cashFundingNote({ name: "Morgan Stanley · US61690D6W39 · 2025-06-23", assetType: "international-bond", maturityDate: "2030-12-18" }), "Morgan Stanley · 18/12/2030");
});
