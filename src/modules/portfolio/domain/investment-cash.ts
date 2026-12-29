import { Prisma } from "@/generated/prisma/browser";
import { recordedBondAcquisition, recordedTradeAmounts } from "./purchase-cost";
import { cashDecimal, type CashCurrency, type CashLeg } from "./cash-ledger";

type Decimal = InstanceType<typeof Prisma.Decimal>;
export type InvestmentCashSource = {
  id: string; kind: string; occurredOn: Date; createdAt: Date;
  quantity: Decimal; unitPriceBrl: Decimal | null; amountBrl: Decimal;
  note: string | null; transferId: string | null;
  position: { asset: { baseCurrency: string; assetType: string | null; cashAccount: boolean } };
};
/** Recover actual native all-in payments. Never substitute today's FX or the
 * reporting preference for the payment currency. Unknown foreign amounts block migration.
 */
export function investmentCashLeg(source: InvestmentCashSource, order: number): CashLeg | null {
  const asset = source.position.asset;
  if(asset.assetType === "pension") return null; // Payroll and employer payments are external to portfolio cash.
  if (asset.cashAccount || ["brl-cash", "usd-balance", "eur-balance"].includes(asset.assetType ?? "")) throw new Error("Existing cash holdings require reconciliation before enabling the cash ledger.");
  if (source.transferId || source.kind === "INCOME") return null;
  if (source.kind === "OPENING" && asset.assetType !== "savings") throw new Error("An opening holding requires its actual funding or delivery classification.");
  if (source.kind !== "CONTRIBUTION" && source.kind !== "WITHDRAWAL" && source.kind !== "OPENING") return null;
  const currency: CashCurrency = asset.assetType === "crypto" ? "USD" : asset.baseCurrency === "EUR" ? "EUR" : asset.baseCurrency === "USD" ? "USD" : "BRL";
  if (!["USD", "EUR", "BRL"].includes(asset.baseCurrency) && asset.assetType !== "crypto") throw new Error("Unsupported payment currency.");
  const trade = recordedTradeAmounts(source);
  const bond = recordedBondAcquisition(source);
  let amount: Decimal | null = null;
  if (trade) {
    const rate = / FX (\d+(?:\.\d+)?) BRL\/(USD|EUR|BRL)\./.exec(source.note ?? "");
    if (rate && rate[2] === currency && trade.currency === currency) amount = trade.nativeAmount;
  } else if (bond) {
    const paid = /^Bond acquisition: (USD|EUR) (\d+(?:\.\d+)?)/.exec(source.note ?? "");
    if (paid && paid[1] === currency) amount = new Prisma.Decimal(paid[2]);
  } else if (asset.assetType === "savings") {
    const saved = /^Savings (?:contribution|withdrawal): (USD|EUR|BRL) (-?\d+(?:\.\d+)?); event /.exec(source.note ?? "");
    if (saved && saved[1] === currency) amount = new Prisma.Decimal(saved[2]).abs();
  } else if (currency === "BRL") {
    const net = /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(source.note ?? "");
    amount = new Prisma.Decimal(net?.[1] ?? source.amountBrl);
  }
  if (!amount || !amount.isFinite() || amount.lt(0)) throw new Error(`The original ${currency} cash amount is unavailable for transaction ${source.id}.`);
  // The precision of an entered trade can exceed cents. Keep it until display.
  const signed = source.kind === "CONTRIBUTION" || source.kind === "OPENING" ? amount.neg() : amount;
  return { id: source.id, day: source.occurredOn.toISOString().slice(0, 10), currency, amount: cashDecimal(signed.toFixed()).toFixed(), order, external: false };
}

/** Payroll funding enters pension NAV without becoming spendable portfolio cash. */
export function pensionFundingLegs(sources:InvestmentCashSource[]):CashLeg[]{
 return sources.filter(source=>source.position.asset.assetType==='pension'&&['OPENING','CONTRIBUTION','WITHDRAWAL'].includes(source.kind)).map((source,order)=>{
  if(!source.unitPriceBrl?.gt(0))throw Error('The original pension funding exchange rate is unavailable.');
  const native=source.amountBrl.div(source.unitPriceBrl).toDecimalPlaces(2);
  return {id:source.id,day:source.occurredOn.toISOString().slice(0,10),currency:'EUR',amount:(source.kind==='WITHDRAWAL'?native.neg():native).toFixed(),external:true,order};
 });
}
