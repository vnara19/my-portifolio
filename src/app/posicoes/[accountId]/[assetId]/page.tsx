import {PensionPlanSettings} from '@/modules/portfolio/ui/pension-plan-settings';
import {PensionBalanceChart} from '@/modules/portfolio/ui/pension-balance-chart';
import {pensionResult} from '@/modules/portfolio/domain/pension-result';
import {PensionResultCard} from '@/modules/portfolio/ui/pension-result-card';
import {PensionPanel} from '@/modules/portfolio/ui/pension-panel';
import {readPensionAsset} from '@/modules/portfolio/application/irish-pension';
import { getServerT } from "@/lib/i18n/server";
import { getReportingCurrency } from "@/modules/portfolio/application/reporting-preference";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/product/app-shell";
import { getUserDb } from "@/lib/user-db";
import { getEditingCatalog } from "@/modules/portfolio/application/get-editing-catalog";
import { getMonthContext } from "@/modules/portfolio/application/get-month-context";
import { getPortfolioGains } from "@/modules/portfolio/application/get-portfolio-gains";
import { getMonthPositions } from "@/modules/portfolio/application/get-month-positions";
import { getPositionHistory, type PositionHistoryView } from "@/modules/portfolio/application/get-position-history";
import { positionTitle } from "@/modules/portfolio/presentation/position-display";
import { formatMonthCompact } from "@/modules/portfolio/presentation/portfolio-format";
import { PositionDetail, type PositionEditing } from "@/modules/portfolio/ui/position-detail";

export const dynamic = "force-dynamic";

type PositionPageProps = {
  params: Promise<{ accountId: string; assetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PositionPageProps): Promise<Metadata> {
  const tr=await getServerT();
  const { assetId } = await params;
  const asset = await (await getUserDb())
    ?.asset.findUnique({ where: { id: assetId }, select: { name: true, ticker: true } })
    .catch(() => null);

  return { title: asset ? positionTitle(asset.name, asset.ticker) : tr("Position") };
}


export default async function PositionPage({ params, searchParams }: PositionPageProps) {
  const [{ accountId, assetId }, query] = await Promise.all([params, searchParams]);
  const mes = typeof query.mes === "string" ? query.mes : undefined;
  const { months, selected } = await getMonthContext(mes);
  const [history, month, catalog] = await Promise.all([
    getPositionHistory({ accountId, assetId, months, selected }),
    selected ? getMonthPositions(selected.referenceDate) : Promise.resolve(null),
    getEditingCatalog(),
  ]);


  if (history?.quoteSymbol?.startsWith("TD:TESOURO-SELIC:")) {
    const holdings = month?.positions.filter(position => position.quoteSymbol?.startsWith("TD:TESOURO-SELIC:") && !position.liquidated);
    history.treasurySelicStockBrl = holdings ? holdings.reduce((total, position) => total + position.totalBrl, 0) : null;
  }

  const positionMonths = history ? monthsWithPosition(history, query.contas === "todas") : null;

  if (history && positionMonths && positionMonths.size > 0 && !positionMonths.has(history.selectedMonth)) {
    const target =
      [...positionMonths].filter((month) => month <= history.selectedMonth).at(-1) ?? [...positionMonths][0];
    const next = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
      for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
        next.append(key, entry);
      }
    }

    next.set("mes", target);
    redirect(`/posicoes/${accountId}/${assetId}?${next.toString()}`);
  }

  const editing: PositionEditing | null = month
    ? {
        position:
          month.positions.find((position) => position.accountId === accountId && position.assetId === assetId) ?? null,
        month: {
          id: month.id,
          label: formatMonthCompact(month.referenceDate),
          isCurrent: month.isCurrent,
          quotes: month.quotes,
          isLocked: month.isLocked,
          referenceDate: month.referenceDate,
        },
        occupied: month.positions.map((position) => `${position.accountId}:${position.assetId}`),
        catalog,
      }
    : null;

  const allAccounts = Boolean(history?.all) && query.contas === "todas";
  const valuations = month?.positions.filter(position =>
    position.assetId === assetId && !position.liquidated && (allAccounts || position.accountId === accountId)) ?? [];
  const reportingCurrency = await getReportingCurrency();
  const referenceRate = reportingCurrency === "BRL" ? 1 : reportingCurrency === "EUR" ? month?.eurRate ?? null : month?.usdRate ?? null;
  const composition = month && history && valuations.length > 0
    ? (await getPortfolioGains(month.referenceDate, referenceRate, reportingCurrency, {
        assetId, accountId: allAccounts ? undefined : accountId, valuations,
      })).composition
    : undefined;

  const breakdown = composition ? {
    totalUsd: composition.totalUsd,
    percent: composition.percent,
    costUsd: composition.costUsd,
    priceUsd: composition.priceUsd,
    fxUsd: composition.fxUsd,
    adjustmentUsd: composition.adjustmentUsd,
  } : composition;

  const pension=await readPensionAsset(assetId);
  const pensionPlan=pension?.plans.find(p=>p.id===assetId);
  const pensionRate=reportingCurrency==='EUR'?1:reportingCurrency==='BRL'?month?.eurRate:month?.eurRate&&month?.usdRate?month.eurRate/month.usdRate:null;
  const pensionBreakdown=pensionPlan&&history?pensionResult(pensionPlan.plan,history.referenceDay,reportingCurrency,pensionRate?String(pensionRate):null):null;
  return (
    <AppShell
      active="positions"
      months={positionMonths && positionMonths.size > 0 ? months.filter((month) => positionMonths.has(month.month)) : months}
      selectedMonth={selected?.month ?? null}
      context={history ? { kind: "position", label: positionTitle(history.assetName, history.ticker) } : undefined}
    >
      <PositionDetail pensionTitle={pension?<PensionPlanSettings titleOnly state={pension} assetId={assetId}/>:undefined} pensionHeader={pension?<PensionPlanSettings state={pension} assetId={assetId}/>:undefined} history={history} editing={pension?null:editing} composition={breakdown} pensionBalanceChart={pensionPlan&&history?<PensionBalanceChart plan={pensionPlan.plan} asOf={history.referenceDay}/>:undefined} pensionComposition={pension?<PensionResultCard result={pensionBreakdown}/>:undefined} pensionPanel={pension?<PensionPanel key={assetId} state={pension} assetId={assetId}/>:undefined} />
    </AppShell>
  );
}


function monthsWithPosition(history: PositionHistoryView, allAccounts: boolean) {
  const view = allAccounts && history.all ? history.all : history.account;
  return new Set(view.slots.filter((slot) => slot.kind === "present").map((slot) => slot.month));
}
