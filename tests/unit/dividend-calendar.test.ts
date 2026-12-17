import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDivvyDividendPage, parseDividendSearchIsin, parseNasdaqDividends } from "@/modules/quotes/domain/dividend-calendar";
const page = (data: unknown) => `window.__REACT_QUERY_STATE__ = JSON.parse(${JSON.stringify(JSON.stringify({ queries: [{ state: { data } }] }))});`;
test("calendar accepts only declared payments of the exact ISIN with valid payment dates", () => {
  const record = { id: 1, exDate: "2026-12-17", payDate: "2026-12-29", amount: 0.344874, currency: "USD", forecast: false };
  const result = parseDivvyDividendPage(page({ isin: "IE00B3XXRP09", dividendYield: .0096, dividends: [record, { ...record, id: 2, forecast: true }, { ...record, id: 3, payDate: "2026-02-30" }, { ...record, id: 4, payDate: "2026-12-01" }] }), "IE00B3XXRP09", "2026-12-17");
  assert.equal(result?.dividends.length, 1); assert.equal(result?.dividends[0].amount, "0.344874"); assert.equal(result?.yieldPercent, .96);
  assert.equal(parseDivvyDividendPage(page({ isin: "WRONG", dividends: [record] }), "IE00B3XXRP09", "2026-12-17"), null);
  assert.deepEqual(parseDivvyDividendPage(page({ isin: "IE00BD4TXV59", dividends: [], dividendYield: null }), "IE00BD4TXV59", "2026-12-17")?.dividends, []);
});
test("identity rejects ambiguous tickers and ADR mix-ups; cross-listings require verified issuer name", () => {
  const html = page({ symbols: [{ symbol: "SAP", name: "SAP SE", isin: "DE0007164600", exchange: "XFRA" }, { symbol: "SAP", name: "SAP SE", isin: "US8030542042", exchange: "XNYS" }] });
  assert.equal(parseDividendSearchIsin(html, "SAP.DE"), "DE0007164600");
  assert.equal(parseDividendSearchIsin(html, "SAP"), "US8030542042");
  const air = page({ symbols: [{ symbol: "AIR", name: "Airbus SE", isin: "NL0000235190", exchange: "XFRA" }] });
  assert.equal(parseDividendSearchIsin(air, "AIR.PA"), null);
  assert.equal(parseDividendSearchIsin(air, "AIR.PA", "Airbus SE"), "NL0000235190");
  assert.equal(parseDividendSearchIsin(air, "AIR.PA", "Another issuer"), null);
});
test("Nasdaq uses cash-event amounts, never its annualized header", () => {
  const data = parseNasdaqDividends({ data: { yield: "0.33%", annualizedDividend: "1.08", dividends: { rows: [{ type: "Cash", amount: "$0.27", currency: "USD", exOrEffDate: "11/12/2026", paymentDate: "11/16/2026" }] } } }, "AAPL", "2026-12-17");
  assert.equal(data?.dividends[0].amount, "0.27"); assert.equal(data?.dividends[0].paymentDate, "2026-11-16");
});
test("share-class punctuation resolves BRK-B to BRK.B without selecting a related income ETF", () => {
  const html = page({ symbols: [{ symbol:"BRK.B",isin:"US0846707026",exchange:"XNYS" },{ symbol:"BRKC",isin:"US88634T8320",exchange:"XNYS" }] });
  assert.equal(parseDividendSearchIsin(html,"BRK-B"),"US0846707026");
});
