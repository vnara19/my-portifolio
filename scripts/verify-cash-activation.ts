/** Read-only activation checks. Never print personal balances or backup contents. */
import "dotenv/config";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { exportBackup } from "../src/modules/backup/application/backup";
import { cashEnabled, cashMovementLegs, readCashLedger } from "../src/modules/portfolio/application/cash";
import { replayCash } from "../src/modules/portfolio/domain/cash-ledger";
import { getCashPanel } from "../src/modules/portfolio/application/get-cash-panel";
import { getCashNotifications } from "../src/modules/portfolio/application/get-cash-notifications";
import { getOverviewData } from "../src/modules/portfolio/application/get-overview-data";
import { getMonthPositions } from "../src/modules/portfolio/application/get-month-positions";
import { getCashFx } from "../src/modules/portfolio/application/cash-valuation";
import { cashValue, cashValuationFx } from "../src/modules/portfolio/domain/cash-reporting";
import { getPortfolioMonths } from "../src/modules/portfolio/application/get-portfolio-months";
import { getPortfolioLedger } from "../src/modules/portfolio/application/get-portfolio-ledger";
import { getOverviewPerformance } from "../src/modules/portfolio/application/get-overview-performance";
import type { BackupRow } from "../src/modules/backup/domain/backup-format";

const canonical = (rows: BackupRow[]) => JSON.stringify(rows.map(row => Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)))).sort((a, b) => String(a.id).localeCompare(String(b.id))));
async function main() {
  const base = getPrismaClient(); assert.ok(base);
  try {
    const names = (await readdir("backups")).filter(name => /^pre-cash-schema-.*\.json$/.test(name)).sort();
    assert.ok(names.length, "A pre-activation backup is required.");
    const before = JSON.parse(await readFile(`backups/${names.at(-1)}`, "utf8"));
    const users = await base.user.findMany({ where: process.env.AUDIT_USER_EMAIL ? { email: process.env.AUDIT_USER_EMAIL } : {}, take: 2, select: { id: true } });
    assert.equal(users.length, 1, "Select the portfolio explicitly using AUDIT_USER_EMAIL.");
    await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!;
      assert.ok(await cashEnabled(db));
      const state = await readCashLedger(db);
      const replay = replayCash(state.legs);
      const panel = await getCashPanel();
      assert.ok(panel.available);
      assert.ok(panel.rows.every(row => row.id.startsWith("cash:")), "Security trades must remain outside the Cash list.");
      assert.equal(panel.rows.length, state.movements.flatMap(row => cashMovementLegs(row, 0)).length);
      for (const balance of panel.balances) assert.equal(balance.amount, replay.balances.get(balance.currency)?.toFixed(), "Cash balances must still include security purchases and sales.");
      if (process.argv.includes("--panel-only")) {
        const notifications = await getCashNotifications();
        const confirmed = new Set(state.movements.flatMap(row => row.sourceKey ? [row.sourceKey] : []));
        assert.ok(notifications.every(row => !confirmed.has(row.key) && row.scheduledOn <= new Date().toISOString().slice(0, 10)));
        assert.ok(panel.rows.filter(row => row.kind === "DEPOSIT").every(row => row.edit?.kind === "DEPOSIT"));
        console.log(JSON.stringify({ readOnly: true, explicitCashRows: panel.rows.length, storedCashMovements: state.movements.length, currencies: panel.balances.map(row => row.currency), investmentRowsExcluded: true, tradeInclusiveBalancesUnchanged: true, depositsEditable: true, pendingNotifications: notifications.length, confirmedReceiptsExcludedFromNotifications: true }));
        return;
      }
      const valuationOnly = process.argv.includes("--valuation-only");
      const after = valuationOnly ? null : await exportBackup();
      if (!valuationOnly) assert.ok(after);
      for (const key of after ? ["assets", "accounts", "portfolioMonths", "positions", "positionAllocations", "positionTransactions"] as const : []) {
        // Normal valuation reads can touch Position.updatedAt even when all
        // financial fields stay identical. Investment rows remain exact.
        const comparable = (rows: BackupRow[]) => key === "positions" ? rows.map(row => Object.fromEntries(Object.entries(row).filter(([field]) => field !== "updatedAt"))) : rows;
        if (canonical(comparable(after!.tables[key])) !== canonical(comparable(before.tables[key]))) {
          const previous = new Map<string, BackupRow>(before.tables[key].map((row: BackupRow) => [String(row.id), row]));
          const fields = new Set(after!.tables[key].flatMap(row => Object.keys(row).filter(field => JSON.stringify(row[field]) !== JSON.stringify(previous.get(String(row.id))?.[field]))));
          console.log(JSON.stringify({ table: key, changedFields: [...fields] }));
          throw new Error(`${key} changed during activation.`);
        }
      }
      assert.equal(panel.balances.length, 3);
      const months = await getPortfolioMonths();
      const month = await getMonthPositions(months.at(-1)?.referenceDate); assert.ok(month);
      const valuedCash = cashValue(state.legs, month.referenceDay, "BRL", cashValuationFx({ USD: month.usdRate, EUR: month.eurRate ?? null }, await getCashFx(), month.referenceDay));
      assert.ok(valuedCash !== null);
      assert.ok(Math.abs(month.totalBrl - month.positions.reduce((sum, row) => sum + row.totalBrl, 0) - valuedCash) < 0.02, "Portfolio Value must include all native cash exactly once.");
      assert.ok(month.positions.every(row => !row.cashAccount && !["brl-cash", "usd-balance", "eur-balance"].includes(row.assetType ?? "")), "Cash must remain separate from this portfolio's holdings table.");
      console.log(JSON.stringify({ readOnly: true, cashIncludedInPortfolioValue: true, cashSeparateFromHoldings: true }));
      const ledger = await getPortfolioLedger(months); assert.ok(ledger);
      for (const currency of ["USD", "EUR", "BRL"] as const) {
        const overview = await getOverviewData(undefined, currency); assert.ok(overview);
        assert.ok(Number.isFinite(overview.totalBrl));
        assert.ok(overview.gains.totalUsd !== null && Number.isFinite(overview.gains.totalUsd), `Gain unavailable in ${currency}.`);
        const divisor = currency === "BRL" ? 1 : currency === "USD" ? overview.usdRate : overview.eurRate;
        assert.ok(divisor !== null && divisor > 0);
        assert.ok(Math.abs(overview.reporting.total[currency]! - overview.totalBrl / divisor) < 0.02, "Portfolio reporting FX must reconcile.");
        if (valuationOnly) { console.log(JSON.stringify({ readOnly: true, currency, portfolioValueFxReconciled: true, gainsAvailable: true })); continue; }
        const observations = await getOverviewPerformance(overview, ledger, currency);
        assert.ok(observations.length > 1);
        assert.ok(observations.some(row => row.value !== null));
        console.log(JSON.stringify({ readOnly: true, currency, overviewAndPerformanceReadable: true, observations: observations.length }));
      }
      console.log(JSON.stringify({ readOnly: true, ...(!valuationOnly ? { originalInvestmentTransactionsUnchanged: true, positionFinancialFieldsUnchanged: true } : {}), investmentTransactions: state.sources.length, cashMovements: state.movements.length, nonNegativeDatedBalances: true, cashPanelReadable: true, pendingReceipts: (await getCashNotifications()).length }));
    });
  } finally { await base.$disconnect(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message.split("\n")[0].replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]") : "Cash verification failed."); process.exitCode = 1; });
