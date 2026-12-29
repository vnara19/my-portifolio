import { registerMcpTradeTools } from "./trade-tools";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/server";
import { getUserDb,currentPortfolioId } from "@/lib/user-db";
import { getMonthPositions } from "@/modules/portfolio/application/get-month-positions";
import { getOverviewData } from "@/modules/portfolio/application/get-overview-data";
import { getCashPanel } from "@/modules/portfolio/application/get-cash-panel";
import { pendingCashReceipts } from "@/modules/portfolio/application/cash-receipts";
import { recordedTradeAmounts, recordedBondAcquisition } from "@/modules/portfolio/domain/purchase-cost";
import { investmentCashLeg } from "@/modules/portfolio/domain/investment-cash";
import { cashDecimal } from "@/modules/portfolio/domain/cash-ledger";
import { isAutomaticAccrualNote } from "@/lib/transaction-notes";
import { CASH_CURRENCIES } from "@/modules/portfolio/domain/cash-ledger";
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const toolResult = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });
async function safeRead(operation: () => Promise<ReturnType<typeof toolResult>>) {
  try { return await operation(); }
  catch { return { isError: true, content: [{ type: "text" as const, text: "Portfolio data is temporarily unavailable. No financial records were changed." }] }; }
}
async function latestContext(userId: string, currency?: typeof CASH_CURRENCIES[number]) {
  const db = (await getUserDb())!;
  const [user, month] = await Promise.all([db.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(),userId }, select: { reportingCurrency: true } }), db.portfolioMonth.findFirst({ orderBy: { referenceDate: "desc" }, select: { referenceDate: true } })]);
  return { db, month, currency: currency ?? CASH_CURRENCIES.find(code => code === user.reportingCurrency) ?? "USD" };
}
/** Financial tools reuse the site's existing calculations. They never roll over
 * months, refresh providers, create funding or write investment/cash records. */
export function portfolioMcpServer(userId: string, canWrite = false, invalidate: () => void = () => {}, portfolios:{id:string;name:string}[]=[], portfolioId?:string) {
  const result=(value:unknown)=>toolResult({...value as object,...(portfolioId?{portfolioId}:{})});
  const server = new McpServer({ name: "My Portfolio", version: "1.0.0" });
  server.registerTool("portfolio_list",{description:"List the portfolios this connection is authorized to access. Supply the chosen portfolioId in every financial tool call; required when more than one portfolio is available.",inputSchema:z.object({portfolioId:z.string().uuid().optional()}),annotations},async()=>result({portfolios}));
  server.registerTool("portfolio_overview", { description: "Read portfolio value, gains, received dividends and native cash in a chosen reporting currency. Missing financial data remains null. Values use existing stored quotes; this does not refresh markets.", inputSchema: z.object({ portfolioId:z.string().uuid().optional(), currency: z.enum(CASH_CURRENCIES).optional() }), annotations }, async ({ currency }) => safeRead(async () => {
    const ctx = await latestContext(userId,currency);
    const [overview,cash] = await Promise.all([ctx.month ? getOverviewData(ctx.month.referenceDate,ctx.currency) : null, getCashPanel()]);
    return result({ retrievedAt: new Date().toISOString(), reportingCurrency: ctx.currency, valuationMonth: ctx.month?.referenceDate.toISOString().slice(0,7) ?? null, portfolioValue: overview?.reporting.total[ctx.currency] ?? null, unrealizedGain: overview?.gains.unrealizedUsd ?? null, realizedGain: overview?.gains.realizedUsd ?? null, totalGain: overview?.gains.totalUsd ?? null, totalDividends: overview ? overview.dividendsReceived : null, cash: cash.balances });
  }));
  server.registerTool("portfolio_positions", { description: "Read current investment holdings, exact recorded quantities, native values and reporting-currency values. Cash is separate. This reads the latest stored portfolio month.", inputSchema: z.object({ portfolioId:z.string().uuid().optional(), currency: z.enum(CASH_CURRENCIES).optional(), includeSold: z.boolean().default(false) }), annotations }, async ({ currency, includeSold }) => safeRead(async () => {
    const ctx = await latestContext(userId,currency), month = ctx.month ? await getMonthPositions(ctx.month.referenceDate) : null;
    const rate = ctx.currency === "BRL" ? 1 : ctx.currency === "USD" ? month?.usdRate : month?.eurRate;
    return result({ retrievedAt: new Date().toISOString(), reportingCurrency: ctx.currency, valuationDate: month?.referenceDay ?? null, positions: (month?.positions ?? []).filter(p => !p.cashAccount && (includeSold || !p.liquidated)).map(p => ({ assetId: p.assetId, name: p.assetName, ticker: p.ticker, type: p.assetType, sold: p.liquidated, quantity: p.quantityText, nativeCurrency: p.valueCurrency, nativeValue: p.nativeValue, reportingValue: rate && rate > 0 ? p.totalBrl / rate : null, maturityDate: p.maturityDate })), cash: (await getCashPanel()).balances });
  }));
  server.registerTool("portfolio_transactions", { description: "Read up to 200 actual trades, cash movements, dividends and conversions within an optional date range. If truncated, narrow the date range. No pending forecast is reported as an actual transaction.", inputSchema: z.object({ portfolioId:z.string().uuid().optional(), from: day.optional(), to: day.optional(), category: z.enum(["all","trades","cash","dividends","conversions"]).default("all"), limit: z.number().int().min(1).max(200).default(100) }).refine(value => !value.from || !value.to || value.from <= value.to, "Start date must precede end date."), annotations }, async ({ from,to,category,limit }) => safeRead(async () => {
    const db = (await getUserDb())!, occurredOn = { ...(from ? { gte: new Date(from) } : {}), lte: new Date(to ?? new Date().toISOString().slice(0,10)) };
    const [trades,money,receipts] = await Promise.all([
      ["all","trades"].includes(category) ? db.positionTransaction.findMany({ where: { occurredOn }, orderBy: [{ occurredOn:"desc" },{ createdAt:"desc" },{ id:"desc" }], take: limit + 1, include: { position: { select: { asset: { select: { name:true,ticker:true,baseCurrency:true,assetType:true,cashAccount:true } } } } } }) : [],
      category !== "trades" ? db.cashMovement.findMany({ where: { occurredOn, ...(category === "dividends" ? { kind:"DIVIDEND" } : category === "conversions" ? { kind:"EXCHANGE" } : category === "cash" ? { kind: { notIn: ["DIVIDEND","EXCHANGE"] } } : {}) }, orderBy: [{ occurredOn:"desc" },{ createdAt:"desc" },{ id:"desc" }], take: limit + 1 }) : [],
      db.cashMovement.findMany({ where: { sourceTransactionId: { not:null } }, select: { sourceTransactionId:true } }),
    ]);
    const linked = new Set(receipts.map(row => row.sourceTransactionId));
    const rows = [...trades.filter(row => !linked.has(row.id) && !isAutomaticAccrualNote(row.note)).map(row => { const native = recordedTradeAmounts(row), bond = recordedBondAcquisition(row); let cash = null; try { cash = investmentCashLeg(row,0); } catch { /* Older records may only have their explicit BRL storage amount. */ } return { id:row.id,date:row.occurredOn.toISOString().slice(0,10),type:row.transferId ? "Custody transfer" : row.kind === "CONTRIBUTION" ? "Buy" : row.kind === "WITHDRAWAL" ? "Sell" : row.kind,asset:row.position.asset.name,ticker:row.position.asset.ticker,quantity:row.quantity.toFixed(),currency:cash?.currency ?? native?.currency ?? bond?.currency ?? "BRL",recordedBrl:row.amountBrl.toFixed(),amount:(cash ? cashDecimal(cash.amount).abs().toFixed() : undefined) ?? native?.nativeAmount.toFixed() ?? (bond ? bond.price.mul(row.quantity).toFixed() : /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(row.note ?? "")?.[1] ?? row.amountBrl.toFixed()) }; }), ...money.map(row => ({ id:row.id,date:row.occurredOn.toISOString().slice(0,10),type:row.kind,currency:row.currency,amount:row.amount.toFixed(),...(row.kind === "EXCHANGE" ? { receivedCurrency:row.toCurrency,receivedAmount:row.toAmount?.toFixed(),feeCurrency:row.feeCurrency,fee:row.fee.toFixed() } : {}) }))].sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    return result({ transactions:rows.slice(0,limit),truncated:rows.length>limit || trades.length>limit || money.length>limit });
  }));
  server.registerTool("portfolio_income", { description: "Read actual received dividends/coupons separately from pending bond receipts. Pending receipts are forecasts and are not spendable cash.", inputSchema: z.object({ portfolioId:z.string().uuid().optional(), from:day.optional(),to:day.optional() }), annotations }, async ({ from,to }) => safeRead(async () => {
    const db = (await getUserDb())!, on = to ?? new Date().toISOString().slice(0,10);
    const rows = await db.cashMovement.findMany({ where: { kind: { in:["DIVIDEND","COUPON"] },occurredOn:{ ...(from ? {gte:new Date(from)} : {}),lte:new Date(on) } }, orderBy:{occurredOn:"desc"},take:201 });
    const assets = new Map((await db.asset.findMany({ where:{id:{in:rows.flatMap(row=>row.assetId?[row.assetId]:[])}},select:{id:true,name:true,ticker:true} })).map(row=>[row.id,row]));
    return result({ received:rows.slice(0,200).map(row=>({type:row.kind,asset:row.assetId?assets.get(row.assetId)?.name:null,date:row.occurredOn.toISOString().slice(0,10),currency:row.currency,netAmount:row.amount.toFixed()})),truncated:rows.length>200,pendingBondReceipts:await pendingCashReceipts(db,new Date().toISOString().slice(0,10)) });
  }));
  server.registerTool("portfolio_trade_requirements", { description:"List owned assets and the exact fields required to record a purchase or sale. Read only; never records an investment.", inputSchema:z.object({portfolioId:z.string().uuid().optional()}), annotations }, async () => safeRead(async () => {
    const db=(await getUserDb())!;
    return result({ required:["requestId (new UUID per trade; reuse only for identical retries)","assetId OR market + ticker","side (BUY/SELL)","date (YYYY-MM-DD)","currency (USD/EUR/BRL)","quantity","price (native per unit)","commission (native, 0 if none)"], optional:"funding: exact cash shortfall, only after the user agrees to record a deposit", supportedMarkets:["crypto","us-market","eu-market","br-market"], contractProducts:"Use the application form for bonds and CDBs.", assets:await db.asset.findMany({where:{cashAccount:false},select:{id:true,name:true,ticker:true,assetType:true,baseCurrency:true}}) });
  }));
  if (canWrite) registerMcpTradeTools(server, invalidate);
  return server;
}
