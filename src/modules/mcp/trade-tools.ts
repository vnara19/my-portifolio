import { createHash } from "node:crypto";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { currentPortfolioId, getUserDb } from "@/lib/user-db";
import { addPosition, MonthEditError, type NewAssetInput } from "@/modules/portfolio/application/month-editing";
import { cashEnabled, cashFunding } from "@/modules/portfolio/application/cash";
import { ensureDatedMonth } from "@/modules/portfolio/application/month-rollover";
import { checkTicker } from "@/modules/quotes/application/check-ticker";
import { CASH_CURRENCIES, CashBalanceError, cashDecimal } from "@/modules/portfolio/domain/cash-ledger";
import { CurrencyRequiredError } from "@/modules/portfolio/domain/currency-settings";
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value && value >= "2000-01-01" && value <= new Date().toISOString().slice(0,10));
const amount = z.string().max(48).refine(value => { try { return cashDecimal(value).gte(0); } catch { return false; } });
export const mcpTradeInput = z.object({
  portfolioId:z.string().uuid().optional(), requestId: z.string().uuid(), assetId: z.string().uuid().optional(),
  market: z.enum(["crypto","us-market","eu-market","br-market"]).optional(), ticker: z.string().trim().min(1).max(120).optional(),
  side: z.enum(["BUY","SELL"]), date: day, currency: z.enum(CASH_CURRENCIES),
  quantity: amount.refine(value => cashDecimal(value).gt(0)), price: amount.refine(value => cashDecimal(value).gt(0)), commission: amount,
  funding: z.object({ day, currency: z.enum(CASH_CURRENCIES), amount: amount.refine(value => cashDecimal(value).gt(0)) }).optional(),
}).refine(value => Boolean(value.assetId) !== Boolean(value.market && value.ticker), "Choose an owned assetId or an explicit market and ticker.");
export async function recordMcpTrade(input: z.infer<typeof mcpTradeInput>) {
  const data = mcpTradeInput.parse(input), db = (await getUserDb())!;
  if(data.portfolioId&&data.portfolioId!==await currentPortfolioId())throw new MonthEditError("Choose the authorized portfolio for this trade.");
  if (!await cashEnabled(db)) throw new MonthEditError("Enable cash in the application before recording trades through MCP.");
  const hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  const prior = await db.positionTransaction.findFirst({ where: { id: data.requestId }, select: { note: true, occurredOn: true } });
  if (prior) {
    if (!prior.note?.endsWith(`[MCP:${hash}]`)) throw new MonthEditError("This request was already used or edited. Review the existing trade.");
    return { saved: true, alreadyRecorded: true, transactionId: data.requestId, date: prior.occurredOn.toISOString().slice(0,10) };
  }
  const asset = data.assetId ? await db.asset.findFirst({ where: { id: data.assetId, cashAccount: false }, select: { id:true,name:true,assetType:true } }) : null;
  if (data.assetId && !asset) throw new MonthEditError("Choose an asset from your portfolio.");
  if (asset && !["crypto","us-stock","us-etf","br-stock","br-etf","us-market","br-market","eu-market"].includes(asset.assetType ?? "")) throw new MonthEditError("This product requires its contract-specific form in the application.");
  if (data.side === "SELL" && !asset) throw new MonthEditError("Select an owned assetId before selling.");
  if (data.side === "SELL" && data.funding) throw new MonthEditError("A sale cannot request a funding deposit.");
  if (data.funding && (data.funding.currency !== data.currency || data.funding.day > data.date)) throw new MonthEditError("Funding must use the trade currency and precede or share its date.");
  const month = await ensureDatedMonth(data.date);
  let newAsset: NewAssetInput | undefined;
  if (!asset) {
    const checked = await checkTicker({ monthId: month.id, kind: data.market!, ticker: data.ticker! });
    if (checked.status !== "found") throw new MonthEditError("The listing could not be verified. Use an exact exchange-qualified ticker or try again in the application.");
    newAsset = { kind: data.market!, name: checked.name ?? checked.symbol, ticker: checked.symbol, maturityDate: null, quoteCheckToken: checked.token, manualPriceBrl: null };
  }
  await cashFunding.run(data.funding, () => addPosition({ monthId:month.id, request: { id:data.requestId, hash }, addition: {
    ...(asset ? { assetId:asset.id } : { newAsset }), value:data.quantity, valueKind:"quantity", initialKind:"CONTRIBUTION", strategy:null, allocations:[],
    purchase:{ side:data.side, occurredOn:data.date, currency:data.currency, price:data.price, commission:data.commission },
  } }));
  return { saved:true, alreadyRecorded:false, transactionId:data.requestId, date:data.date };
}
export function registerMcpTradeTools(server: McpServer, invalidate: () => void = () => {}) {
  server.registerTool("portfolio_record_trade", { description:"Record a user-requested purchase or sale. Ask the user for missing execution quantity, native price, date, currency and commission; never infer them from live quotes or guess unreadable screenshot values. Use portfolio_trade_requirements to find owned asset IDs. For a new quoted asset supply market and exact ticker. Reuse the same requestId for retries of the identical trade. A cash shortfall saves neither trade nor deposit; ask the user before retrying with explicit funding. Does not execute orders or move money at a broker. Contract-specific bonds and CDBs use the app form.", inputSchema:mcpTradeInput, annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true} }, async input => {
    try { const saved=await recordMcpTrade(input); try { invalidate(); } catch { console.error("MCP trade saved; page invalidation deferred."); } return {content:[{type:"text" as const,text:JSON.stringify(saved)}]}; }
    catch(error) {
      const details=error instanceof CashBalanceError ? {status:"cash_confirmation_required", date:error.day, currency:error.currency, amount:error.shortfall, saved:false} : error instanceof CurrencyRequiredError ? {status:"currency_disabled",saved:false} : {status:"not_saved",saved:false};
      return {isError:true,content:[{type:"text" as const,text:JSON.stringify({...details,message:error instanceof MonthEditError || error instanceof CashBalanceError || error instanceof CurrencyRequiredError ? error.message : "Could not record this trade. Check the portfolio before retrying the same requestId."})}]};
    }
  });
}
