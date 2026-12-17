/** Read-only public-provider coverage audit. No forecasts or receipts are saved. */
import "dotenv/config";
import assert from "node:assert/strict";
import { getPrismaClient } from "../src/lib/prisma";
import { readDividendCalendar } from "../src/modules/quotes/infrastructure/dividend-calendar";
const cases: [string, string][] = [
  ["AAPL","USD"],["MSFT","USD"],["KO","USD"],["JPM","USD"],["AMZN","USD"],["TSLA","USD"],["BRK-B","USD"],
  ["VOO","USD"],["SCHD","USD"],["BND","USD"],["O","USD"],["AMT","USD"],
  ["SAP.DE","EUR"],["SIE.DE","EUR"],["ASML.AS","EUR"],["AIR.PA","EUR"],["VNA.DE","EUR"],["SAN.MC","EUR"],
  ["VUSA.AS","EUR"],["VWRL.AS","EUR"],["VUAA.DE","EUR"],["EUNA.DE","EUR"],
  ["PETR4.SA","BRL"],["VALE3.SA","BRL"],["ITUB4.SA","BRL"],
  ["HGLG11.SA","BRL"],["KNRI11.SA","BRL"],
];
async function main() {
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ take: 2, select: { id: true } }); assert.equal(users.length, 1);
    const assets = await base.asset.findMany({ where: { userId: users[0].id }, select: { name: true, quoteSymbol: true, baseCurrency: true, assetType: true } });
    const eligible = assets.filter(asset => asset.quoteSymbol && /market|stock|etf/.test(asset.assetType ?? ""));
    const queue = [...new Map([...cases.map(([symbol,currency]) => ({ symbol, currency, hint: null as string | null })), ...eligible.map(asset => ({ symbol: asset.quoteSymbol!, currency: asset.baseCurrency, hint: /\b[A-Z]{2}[A-Z0-9]{9}\d\b/.exec(asset.name)?.[0] ?? null }))].map(row => [row.symbol, row])).values()];
    const results: { symbol: string; status: string; payments?: number; futurePayments?: number; source?: string }[] = [];
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        try {
          const data = await readDividendCalendar(row.symbol, row.currency, row.hint);
          const result = { symbol: row.symbol, status: data.dividends.length ? "covered" : "covered-no-declared-dividends", payments: data.dividends.length, futurePayments: data.dividends.filter(row => row.paymentDate > new Date().toISOString().slice(0,10)).length, source: data.source };
          results.push(result); console.log(JSON.stringify(result));
        } catch { const result = { symbol: row.symbol, status: "unavailable" }; results.push(result); console.log(JSON.stringify(result)); }
      }
    }));
    console.log(JSON.stringify({ readOnly: true, tested: results.length, covered: results.filter(row => row.status !== "unavailable").length, unavailable: results.filter(row => row.status === "unavailable").length, currentPortfolioSecurities: eligible.length, currentPortfolioNonDividendAssets: assets.length - eligible.length, currentPortfolioUnavailable: eligible.filter(asset => results.find(row => row.symbol === asset.quoteSymbol)?.status === "unavailable").map(asset => asset.quoteSymbol) }));
  } finally { await base.$disconnect(); }
}
main().catch(() => { console.error("Read-only dividend coverage audit failed."); process.exitCode = 1; });
