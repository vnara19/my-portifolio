import { QuoteUpdateStatus, type PrismaClient } from "@/generated/prisma/client";
import type {
  QuoteFailureView,
  QuoteRefreshRunStatus,
  QuoteRefreshRunView,
} from "@/modules/quotes/domain/quote-refresh";
import { toDateKey } from "@/modules/quotes/domain/calendar";


export type QuoteViewer = {
  symbols: Set<string>;

  assetNames: Map<string, string[]>;
};


/** The caller supplies an ownership-scoped client; the selected month defines visible holdings. */
export async function readQuoteViewer(db: PrismaClient,referenceDate?:Date): Promise<QuoteViewer> {
  const month=await db.portfolioMonth.findFirst({where:referenceDate?{referenceDate}:undefined,orderBy:{referenceDate:"desc"},select:{id:true}});
  if(!month)return {symbols:new Set(),assetNames:new Map()};
  const assets=await db.asset.findMany({
    where:{quoteSymbol:{not:null},positions:{some:{portfolioMonthId:month.id,quantity:{gt:0}}}},
    orderBy:{name:"asc"},select:{name:true,quoteSymbol:true},
  });
  const symbols=new Set<string>(["USD","EUR"]),assetNames=new Map<string,string[]>();
  for(const asset of assets){const symbol=asset.quoteSymbol!;symbols.add(symbol);assetNames.set(symbol,[...(assetNames.get(symbol)??[]),asset.name]);}
  return {symbols,assetNames};
}

type RunRow = {
  id: string;
  status: QuoteRefreshRunStatus;
  quoteDate: Date;
  repricedMonth: Date | null;
  startedAt: Date;
  finishedAt: Date | null;
  errorMessage: string | null;
};

type ResultRow = {
  symbol: string;
  provider: string;
  status: QuoteUpdateStatus;
  errorCode: string | null;
  errorMessage: string | null;
};


export function runViewFor(run: RunRow, results: ResultRow[], viewer: QuoteViewer): QuoteRefreshRunView {
  const own = results.filter((result) => viewer.symbols.has(result.symbol));
  const failed = own.filter((result) => result.status === QuoteUpdateStatus.FAILED);
  const succeeded = own.filter((result) => result.status === QuoteUpdateStatus.SUCCESS).length;
  const failures: QuoteFailureView[] = failed.map((result) => ({
    symbol: result.symbol,
    assets: viewer.assetNames.get(result.symbol) ?? [],
    provider: result.provider,
    errorCode: result.errorCode ?? "UNKNOWN",
    errorMessage: result.errorMessage ?? "Failure without a description.",
  }));

  return {
    id: run.id,
    status: statusFor(run.status, own.length, failed.length, succeeded),
    quoteDate: toDateKey(run.quoteDate),
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    succeeded,
    failures,


    errorMessage:
      failed.length > 0
          ? `${failed.length} of ${own.length} quotes were not updated.`
          : null,
    repricedMonth: run.repricedMonth ? toDateKey(run.repricedMonth).slice(0, 7) : null,
  };
}

function statusFor(
  status: QuoteRefreshRunStatus,
  own: number,
  failed: number,
  succeeded: number,
): QuoteRefreshRunStatus {
  if (status === "RUNNING") {
    return status;
  }

  if (own === 0 || failed === 0) {
    return "COMPLETED";
  }

  return succeeded === 0 ? "FAILED" : "COMPLETED_WITH_ISSUES";
}
