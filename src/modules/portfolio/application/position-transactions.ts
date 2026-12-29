import {splitFactor,splitEligible,replaySplitQuantities} from '../domain/stock-split';
import { databaseReads } from "@/lib/database-reads";
import { executionFxNote } from "../domain/trade-reporting-fx";
import { purchaseCost, purchaseNote, recordedTradeAmounts } from "../domain/purchase-cost";
import { MATURITY_EXIT_NOTE } from "./maturity-exits";
import { fixedIncomeAllocation, fixedIncomeName, readFixedIncomeContract, type BrazilianFixedIncome } from "../domain/brazilian-fixed-income";

/** Apply or undo transactions atomically to the open month. Reject negative balances and mismatched ownership. */
import { PositionTransactionKind, Prisma } from "@/generated/prisma/client";
import { getUserDb, SCOPED_USER } from "@/lib/user-db";
import { primeFixedIncomeRates, valueCdiPositions } from "@/modules/portfolio/application/cdi-positions";
import { fixedIncomePurchaseFx, foldCalculatedIncome, MonthEditError, parseDecimal, withUndo } from "@/modules/portfolio/application/month-editing";
import { WITHDRAWAL_ABOVE_BALANCE } from "@/modules/portfolio/domain/cdi-valuation";
import type { TransactionKind } from "@/modules/portfolio/domain/position-transactions";
import { calendarDay, lastDayOf, toDateKey } from "@/modules/quotes/domain/calendar";


import { buildAssetKey } from "../domain/asset-kinds";
import { ensureDatedMonth } from "./month-rollover";

type Transaction = Prisma.TransactionClient;

export type TransactionInput = {
  positionId: string;
  kind: TransactionKind;

  occurredOn: string;

  quantity: string | null;

  unitPriceBrl: string | null;
  amountBrl: string;
  note?: string | null;
};

const AMOUNT_TOLERANCE = new Prisma.Decimal("0.01");
const MAX_NOTE_LENGTH = 200;

export async function addTransaction(input: { monthId: string; transaction: TransactionInput }) {
  if(input.transaction.note?.startsWith("Stock split: "))throw new MonthEditError("Use the Split form to record a split.");
  return withUndo(input.monthId, async (transaction, month) => {
    const position = await findPosition(transaction, month.id, input.transaction.positionId);



    if (input.transaction.kind === PositionTransactionKind.INCOME && automatic(position)) {
      throw new MonthEditError(`The return for ${position.asset.name} is calculated automatically.`);
    }

    if (position.asset.appliedOn && input.transaction.occurredOn < toDateKey(position.asset.appliedOn)) throw new MonthEditError("The transaction cannot precede this deposit.");
    if (position.asset.maturityDate && input.transaction.occurredOn >= toDateKey(position.asset.maturityDate)) throw new MonthEditError("This investment ends at maturity. Register a new investment instead.");
    const contract = readFixedIncomeContract(position.asset.fixedIncomeContract);
    const values = parseValues(position, month.referenceDate, input.transaction.kind, input.transaction);
    if (contract && input.transaction.kind === "WITHDRAWAL") {
      const day = new Date(input.transaction.occurredOn);
      await valueCdiPositions(transaction, { where: { id: position.id }, asOf: input.transaction.occurredOn });
      const valued = await transaction.position.findUniqueOrThrow({ where: { id: position.id } });
      if (valued.incomeCalculationError) throw new MonthEditError("Rates are incomplete for this withdrawal date. Update the rate history before recording the withdrawal.");
      const available = valued.quantity;
      if (values.amountBrl.gt(available) || available.lte(0)) throw new MonthEditError("The withdrawal exceeds the balance on this date.");
      const ledger = await transaction.positionTransaction.findMany({ where: { occurredOn: { lte: day }, position: { assetId: position.assetId, accountId: position.accountId } }, select: { kind: true, quantity: true } });
      const first = await transaction.position.findFirst({ where: { assetId: position.assetId, accountId: position.accountId }, orderBy: { portfolioMonth: { referenceDate: "asc" } }, select: { openingQuantity: true } });
      const units = ledger.reduce((sum, item) => sum.plus(item.kind === "WITHDRAWAL" ? item.quantity.neg() : item.kind === "CONTRIBUTION" || item.kind === "OPENING" ? item.quantity : 0), first?.openingQuantity ?? new Prisma.Decimal(0));
      const fraction = values.amountBrl.div(available);
      values.quantity = units.mul(fraction).toDecimalPlaces(12);

    }
    await transaction.positionTransaction.create({
      data: { userId: SCOPED_USER, positionId: position.id, ...values },
    });
    await recomputePosition(transaction, position.id, `The withdrawal exceeds the position for ${position.asset.name}.`);
  }, { carryForward: true });
}


type TransactionUpdate = {
  monthId: string;
  transactionId: string;
  transaction: TransactionInput;
  fixedIncome?: { contract: BrazilianFixedIncome; maturityDate: string };
  nativeTrade?: { currency: "BRL" | "USD" | "EUR"; price: string; commission: string; fxBrl: string; userNote?: string; amountInvested?: string };
};

export async function updateTransaction(input: TransactionUpdate) {
  if (input.fixedIncome) return updateFixedIncomePurchase(input, input.fixedIncome);
  return withUndo(input.monthId, async (transaction, month) => {
    const entry = await findMonthTransaction(transaction, month.id, input.transactionId);

    if (entry.note?.startsWith("Stock split: ")) throw new MonthEditError("Delete this split and add the corrected ratio.");
    if (entry.transferId) {
      throw new MonthEditError("A liquidation cannot be partially corrected: delete it and liquidate again.");
    }

    if (entry.positionId !== input.transaction.positionId) {
      throw new MonthEditError("The transaction does not belong to this position.");
    }

    const position = await findPosition(transaction, month.id, entry.positionId);

    const kind = entry.kind === PositionTransactionKind.OPENING ? PositionTransactionKind.OPENING : input.transaction.kind;

    if (kind === PositionTransactionKind.INCOME && entry.kind !== PositionTransactionKind.INCOME && automatic(position)) {
      throw new MonthEditError(`The return for ${position.asset.name} is calculated automatically.`);
    }

    const contract = readFixedIncomeContract(position.asset.fixedIncomeContract);
    if ((contract && (entry.kind === "WITHDRAWAL" || kind === "WITHDRAWAL"))) throw new MonthEditError("Remove this transaction and record it again to recalculate the dated withdrawal and remaining cost.");
    if (contract && entry.kind === "CONTRIBUTION" && entry.occurredOn.getTime() === position.asset.appliedOn?.getTime()) {
      throw new MonthEditError("Use the purchase editor to correct this investment.");
    }
    let values;
    if (input.nativeTrade) {
      if (!position.asset.quoteSymbol || (kind !== "CONTRIBUTION" && kind !== "WITHDRAWAL")) throw new MonthEditError("This transaction is not a trade.");
      const trade = input.nativeTrade;
      const nativeCurrency = position.asset.assetType === "crypto" ? "USD" : position.asset.baseCurrency;
      if (trade.currency !== nativeCurrency) throw new MonthEditError("The trade currency must match the verified trading currency.");
      if (trade.currency === "BRL" && trade.fxBrl !== "1") throw new MonthEditError("BRL transactions use an exchange rate of 1.");
      const side = kind === "WITHDRAWAL" ? "SELL" : "BUY";
      const unrounded = purchaseCost(input.transaction.quantity ?? "", trade.price, trade.commission, trade.fxBrl, side, trade.amountInvested);
      const previous = recordedTradeAmounts(entry);
      // A note/date-only correction must not rewrite a legacy fractional-cent payment.
      const settleInCents = !previous || Boolean(entry.note?.includes(" Settlement rounded to cents.")) ||
        !unrounded.nativeCost.eq(previous.nativeAmount) || !unrounded.quantity.eq(entry.quantity) ||
        !unrounded.unitPriceBrl.eq(entry.unitPriceBrl ?? 0) || !unrounded.feeBrl.eq(previous.feeBrl.toDecimalPlaces(8));
      const cost = settleInCents ? purchaseCost(input.transaction.quantity ?? "", trade.price, trade.commission, trade.fxBrl, side, trade.amountInvested, true) : unrounded;
      const savedNote = entry.note ?? "";
      const storedUserNote = / User note \(encoded\): \S+/.exec(savedNote)?.[0] ?? / User note: ("(?:\\.|[^"\\])*")/.exec(savedNote)?.[0] ?? "";
      const financialNote = storedUserNote ? savedNote.replace(storedUserNote, "") : savedNote;
      const metadataStart = financialNote.search(/ USD (?:valuation|execution) FX:/);
      const tradeNote = metadataStart < 0 ? financialNote : financialNote.slice(0, metadataStart);
      const metadata = metadataStart < 0 ? "" : financialNote.slice(metadataStart);
      const suffix = / Treasury [^;]+?% p\.a\./.exec(tradeNote)?.[0] ?? "";
      const userNote = trade.userNote === undefined ? storedUserNote : trade.userNote ? ` User note (encoded): ${encodeURIComponent(trade.userNote)}` : "";
      const originalNote = tradeNote.replace(/ User note: "(?:\\.|[^"\\])*"/, "").replace(" Settlement rounded to cents.", "").replace(/^(?:Purchase|Sale):.*?BRL\/(?:USD|EUR|BRL)\.(?: Invested [A-Z]{3} [\d.]+\.)?(?: Treasury [^;]+?% p\.a\.)?/, "").trim();
      values = { kind, occurredOn: parseOccurredOn(input.transaction.occurredOn, month.referenceDate), quantity: cost.quantity, unitPriceBrl: cost.unitPriceBrl, amountBrl: cost.amountBrl, note: `${purchaseNote({ ...trade, occurredOn: input.transaction.occurredOn, side }, cost.quantity.toString(), trade.fxBrl, settleInCents)}${suffix}${originalNote ? ` ${originalNote}` : ""}${userNote}` };
      if (values.note.length - userNote.length > MAX_NOTE_LENGTH * 2) throw new MonthEditError("The corrected trade note is too long. Shorten the note before saving.");
      values.note += metadata;
    } else values = parseValues(position, month.referenceDate, kind, input.transaction);
    await transaction.positionTransaction.update({ where: { id: entry.id }, data: values });
    await recomputePosition(transaction, position.id, "The correction would make the position negative.");
  }, { carryForward: true });
}


async function updateFixedIncomePurchase(input: TransactionUpdate, { contract, maturityDate }: NonNullable<TransactionUpdate["fixedIncome"]>) {
  const day = input.transaction.occurredOn;
  if (day < "2000-01-01") throw new MonthEditError("Enter a purchase date from 2000 onward.");
  const reference = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  const appliedOn = parseOccurredOn(day, reference);
  const maturity = new Date(`${maturityDate}T00:00:00Z`);
  if (!Number.isFinite(+maturity) || toDateKey(maturity) !== maturityDate || maturity <= appliedOn) {
    throw new MonthEditError("Enter a valid maturity date after the purchase date.");
  }
  if (contract.indexer !== "CDI" && Number(contract.rate) > 100) throw new MonthEditError("The annual rate must be at most 100%.");
  const db = await getUserDb();
  if (!db) throw new MonthEditError("Sign in to edit the purchase.");
  const source = await findMonthTransaction(db, input.monthId, input.transactionId);
  const holding = await findPosition(db, input.monthId, source.positionId);
  if (!readFixedIncomeContract(holding.asset.fixedIncomeContract) ||
      source.positionId !== input.transaction.positionId || source.kind !== "CONTRIBUTION" ||
      input.transaction.kind !== "CONTRIBUTION" || +source.occurredOn !== holding.asset.appliedOn?.getTime()) {
    throw new MonthEditError("This transaction is not a Brazilian fixed-income purchase.");
  }
  parseAmount(input.transaction.amountBrl);
  const fx = +source.occurredOn !== +appliedOn ? await fixedIncomePurchaseFx(day) : null;
  await primeFixedIncomeRates(db, contract.indexer, day);
  const targetMonth = day.slice(0, 7);
  const sourceMonth = toDateKey(source.occurredOn).slice(0, 7);
  const destination = targetMonth === sourceMonth ? { id: input.monthId } : await ensureDatedMonth(day);
  const anchorId = targetMonth < sourceMonth ? destination.id : input.monthId;
  return withUndo(anchorId, async tx => {
    const entry = await findMonthTransaction(tx, input.monthId, input.transactionId);
    const position = await findPosition(tx, input.monthId, entry.positionId);
    const asset = position.asset;
    const previousContract = readFixedIncomeContract(asset.fixedIncomeContract);
    if (!previousContract || entry.positionId !== input.transaction.positionId || +entry.occurredOn !== +source.occurredOn ||
        entry.kind !== "CONTRIBUTION" || +entry.occurredOn !== asset.appliedOn?.getTime()) {
      throw new MonthEditError("The purchase changed. Reopen it and try again.");
    }
    const updatedContract = { ...contract, basis: previousContract.basis };
    const values = parseValues(position, reference, "CONTRIBUTION", input.transaction);
    const related = await tx.position.findMany({
      where: { assetId: asset.id },
      include: { portfolioMonth: { select: { referenceDate: true } }, transactions: { select: { id: true, occurredOn: true, transferId: true, kind: true } } },
    });
    if (related.some(row => row.accountId !== position.accountId ||
        row.transactions.some(item => item.id !== entry.id && (item.transferId || item.kind === "WITHDRAWAL" || item.occurredOn <= appliedOn || item.occurredOn >= maturity)))) {
      throw new MonthEditError("This purchase has linked movements that must be reconciled before its terms can be corrected.");
    }
    const name = fixedIncomeName(contract, maturityDate, day);
    const account = await tx.account.findUniqueOrThrow({ where: { id: position.accountId }, select: { institution: { select: { name: true } } } });
    const normalizedKey = buildAssetKey({ name, ticker: null, institutionName: account.institution.name, maturityDate });
    if (await tx.asset.findFirst({where: {normalizedKey, id: {not: asset.id}}, select: {id: true}})) {
      throw new MonthEditError("Another investment already uses these contract details.");
    }
    await tx.asset.update({where: {id: asset.id}, data: {name, normalizedKey, appliedOn, maturityDate: maturity, fixedIncomeContract: updatedContract}});
    if (fx) await tx.dailyQuote.createMany({ data: [{ symbol: "USD", quoteDate: new Date(fx.day), instrumentType: "FIAT", baseCurrency: "USD", valueBrl: fx.value, provider: "frankfurter-ecb", fetchedAt: new Date() }], skipDuplicates: true });
    const oldMonth = related.find(row => row.id === position.id)!.portfolioMonth.referenceDate;
    const months = await tx.portfolioMonth.findMany({where: {referenceDate: {gte: reference < oldMonth ? reference : oldMonth}}, orderBy: {referenceDate: "asc"}, select: {id: true, referenceDate: true}});
    const byMonth = new Map(related.map(row => [row.portfolioMonthId, row]));
    const destinationPositionId = byMonth.get(destination.id)?.id ?? (await tx.position.create({data: {
      userId: SCOPED_USER, assetId: asset.id, accountId: position.accountId, portfolioMonthId: destination.id, quantity: 0, totalBrl: 0,
    }, select: {id: true}})).id;
    await tx.positionTransaction.update({where: {id: entry.id}, data: {...values, positionId: destinationPositionId, note: entry.note}});
    const allocation = fixedIncomeAllocation(contract, day, maturityDate);
    let openingQuantity = new Prisma.Decimal(0);
    for (const month of months) {
      const existing = byMonth.get(month.id);
      if (month.referenceDate < reference || month.referenceDate >= maturity) {
        if (existing) await tx.position.delete({where: {id: existing.id}});
        continue;
      }
      const data = {openingQuantity, quantity: openingQuantity, totalBrl: openingQuantity, calculatedIncomeBrl: 0,
        calculationStartDate: month.id === destination.id ? appliedOn : month.referenceDate};
      const id = month.id === destination.id ? destinationPositionId : existing?.id;
      const current = id ? await tx.position.update({where: {id}, data, select: {id: true}}) : await tx.position.create({
        data: {...data, userId: SCOPED_USER, assetId: asset.id, accountId: position.accountId, portfolioMonthId: month.id}, select: {id: true},
      });
      await tx.positionAllocation.deleteMany({where: {positionId: current.id}});
      await tx.positionAllocation.create({data: {...allocation, userId: SCOPED_USER, positionId: current.id, weight: 1, ratePercent: contract.rate}});
      await recomputePosition(tx, current.id, "The correction would make the position negative.");
      openingQuantity = (await tx.position.findUniqueOrThrow({where: {id: current.id}, select: {quantity: true}})).quantity;
    }
    return { assets: [{ ...asset, fixedIncomeContract: previousContract, expectedFixedIncomeContract: updatedContract }] };
  }, { linkedMonths: true });
}

/** Record an FX correction without changing the original trade or its reference. */
export async function recordExecutedUsdFx(input: { monthId: string; transactionId: string; rate: string }) {
  if (!/^\d{1,8}(?:\.\d{1,12})?$/.test(input.rate) || !new Prisma.Decimal(input.rate).gt(0)) {
    throw new MonthEditError("Enter a positive rate in USD per unit of the trade currency.");
  }
  return withUndo(input.monthId, async (tx, month) => {
    const entry = await tx.positionTransaction.findFirst({
      where: { id: input.transactionId, position: { portfolioMonthId: month.id } },
    });
    const native = entry && recordedTradeAmounts(entry);
    if (!entry || entry.transferId || !native || native.currency === "USD") {
      throw new MonthEditError("An original EUR or BRL trade is required.");
    }
    const amendment = executionFxNote(native.currency, input.rate, toDateKey(entry.occurredOn), new Date());
    await tx.positionTransaction.update({ where: { id: entry.id }, data: { note: (entry.note ?? "") + amendment } });
  }, { carryForward: false });
}

export async function removeTransaction(input: { monthId: string; transactionId: string }) {
  const owned = await (await getUserDb())?.positionTransaction.findFirst({ where: { id: input.transactionId, position: { portfolioMonthId: input.monthId } }, select: { position: { select: { asset: { select: { assetType: true } } } } } });
  if (owned?.position.asset.assetType === "international-bond") return (await import("./international-bonds")).removeBondPurchase(input);
  return withUndo(input.monthId, async (transaction, month) => {
    const entry = await findMonthTransaction(transaction, month.id, input.transactionId);
    const legs = entry.transferId
      ? await transaction.positionTransaction.findMany({
          where: { transferId: entry.transferId, position: { portfolioMonthId: month.id } },
          select: { id: true, positionId: true },
        })
      : [{ id: entry.id, positionId: entry.positionId }];

    await transaction.positionTransaction.deleteMany({ where: { id: { in: legs.map((leg) => leg.id) } } });

    for (const positionId of new Set(legs.map((leg) => leg.positionId))) {
      await recomputePosition(transaction, positionId, "Deleting this transaction would make the position negative.");
    }
  }, { carryForward: true });
}

export type LiquidationInput = {
  positionId: string;
  /** YYYY-MM-DD */
  occurredOn: string;

  amountBrl: string;
};


export async function liquidatePosition(input: { monthId: string; liquidation: LiquidationInput }) {
  return withUndo(input.monthId, async (transaction, month) => {
    const { liquidation } = input;
    const position = await findPosition(transaction, month.id, liquidation.positionId);
    const occurredOn = parseOccurredOn(liquidation.occurredOn, month.referenceDate);


    if (!position.quantity.greaterThan(0)) {
      throw new MonthEditError(`${position.asset.name} is already liquidated.`);
    }


    const later = await transaction.position.findFirst({
      where: {
        accountId: position.accountId,
        assetId: position.assetId,
        portfolioMonth: { referenceDate: { gt: month.referenceDate } },
      },
      select: { id: true },
    });

    if (later) {
      throw new MonthEditError(`${position.asset.name} continues in later months. Liquidate it in the last month in which it appears.`);
    }

    const received = parseAmount(liquidation.amountBrl);
    const note = "Liquidation";
    const quoted = Boolean(position.asset.quoteSymbol);
    let balance = position.totalBrl;


    if (automatic(position)) {
      await valueCdiPositions(transaction, { where: { id: position.id }, asOf: toDateKey(occurredOn) });
      await foldCalculatedIncome(transaction, month, position.id, occurredOn);
      balance = (await transaction.position.findUniqueOrThrow({ where: { id: position.id }, select: { totalBrl: true } })).totalBrl;
    }

    if (!quoted) {
      const difference = received.minus(balance);

      if (!difference.isZero()) {
        await transaction.positionTransaction.create({
          data: {
            userId: SCOPED_USER,
            positionId: position.id,
            kind: PositionTransactionKind.INCOME,
            occurredOn,
            quantity: difference.abs(),
            unitPriceBrl: null,
            amountBrl: difference,
            note: difference.isNegative() ? `${note}: received less than the balance` : note,
          },
        });
      }
    }


    const rest = await quantityOf(transaction, position.id);
    await transaction.positionTransaction.create({
      data: {
        userId: SCOPED_USER,
        positionId: position.id,
        kind: PositionTransactionKind.WITHDRAWAL,
        occurredOn,
        quantity: rest,
        unitPriceBrl: quoted ? received.div(rest).toDecimalPlaces(8) : null,
        amountBrl: received,
        note,
      },
    });
    await recomputePosition(transaction, position.id, `${position.asset.name} could not be reduced to zero.`);
  });
}


function automatic(position: { calculationStartDate: Date | null; asset: { autoIncome: boolean; quoteSymbol: string | null } }) {
  return Boolean(position.calculationStartDate && position.asset.autoIncome && !position.asset.quoteSymbol);
}

async function findPosition(transaction: Transaction, monthId: string, positionId: string) {
  const position = await transaction.position.findFirst({
    where: { id: positionId, portfolioMonthId: monthId },
    select: {
      id: true,
      accountId: true,
      assetId: true,
      quantity: true,
      unitPriceBrl: true,
      totalBrl: true,
      calculationStartDate: true,
      asset: true,
    },
  });

  if (!position) {
    throw new MonthEditError("The position does not belong to this reporting month.");
  }

  if(position.asset.assetType === "pension")throw new MonthEditError("Use the Pension form to preserve its contribution breakdown.");
  if (position.asset.assetType === "savings") throw new MonthEditError("Use the Savings panel to change money or rates.");
  if (position.asset.assetType === "international-bond") throw new MonthEditError("Use the bond valuation and coupon form to change this holding.");
  return position;
}

async function findMonthTransaction(transaction: Transaction, monthId: string, transactionId: string) {
  const entry = await transaction.positionTransaction.findFirst({
    where: { id: transactionId, position: { portfolioMonthId: monthId } },
    select: { id: true, kind: true, occurredOn: true, positionId: true, quantity: true, amountBrl: true, unitPriceBrl: true, transferId: true, note: true, position: { select: { asset: { select: { assetType: true } } } } },
  });

  if (!entry) {
    throw new MonthEditError("The transaction does not belong to the selected reporting month or has already been deleted.");
  }

  if (entry.note === MATURITY_EXIT_NOTE) throw new MonthEditError("This is an automatic maturity exit, not a manual withdrawal.");
  if(entry.position.asset.assetType === "pension")throw new MonthEditError("Use the Pension form to preserve its contribution breakdown.");
  if (entry.position.asset.assetType === "savings") throw new MonthEditError("Use the Savings panel to manage its source instructions.");
  if (entry.position.asset.assetType === "international-bond") throw new MonthEditError("Use the bond valuation and cash receipt form for this holding.");
  return entry;
}


async function quantityOf(transaction: Transaction, positionId: string) {
 const position=await transaction.position.findUniqueOrThrow({where:{id:positionId},include:{asset:true,transactions:{orderBy:[{occurredOn:'asc'},{createdAt:'asc'}]}}});
 const replay=replaySplitQuantities(position.openingQuantity,position.transactions);
 for(const change of replay.changes)await transaction.positionTransaction.update({where:{id:change.id},data:{quantity:change.quantity}});
 return position.asset.quoteSymbol?replay.quantity:replay.quantity.plus(position.calculatedIncomeBrl).toDecimalPlaces(2);
}

/** No cash or acquisition cost is created by a split. User notes stay separate from the ratio. */
export async function addStockSplit(input:{monthId:string;assetId:string;date:string;numerator:string;denominator:string;note?:string}){
 splitFactor(input.numerator,input.denominator);
 if((input.note?.length??0)>128)throw new MonthEditError('Use at most 128 characters for the note.');
 return withUndo(input.monthId,async(tx,month)=>{
  const day=parseOccurredOn(input.date,month.referenceDate);
  const asset=await tx.asset.findUniqueOrThrow({where:{id:input.assetId}});
  if(!asset.quoteSymbol||!splitEligible(asset.assetType))throw new MonthEditError('Splits are available for listed stocks and funds only.');
  const holdings=await tx.position.findMany({where:{portfolioMonthId:month.id,assetId:asset.id}});
  if(!holdings.length)throw new MonthEditError('Buy this asset before recording a split.');
  for(const holding of holdings){
   if(await tx.positionTransaction.findFirst({where:{positionId:holding.id,occurredOn:day,note:{startsWith:'Stock split: '}}}))throw new MonthEditError('A split is already recorded for this asset on this date.');
   await tx.positionTransaction.create({data:{userId:SCOPED_USER,positionId:holding.id,kind:'INCOME',occurredOn:day,quantity:0,amountBrl:0,note:`Stock split: ${input.numerator}:${input.denominator}.${input.note?` User note (encoded): ${encodeURIComponent(input.note)}`:''}`}});
   await recomputePosition(tx,holding.id,'The split would leave an invalid holding.');
  }
 },{carryForward:true});
}

export async function recomputePosition(transaction: Transaction, positionId: string, negativeMessage: string) {
  const [plain, position] = await databaseReads(transaction, [
    () => quantityOf(transaction, positionId),
    () => transaction.position.findUniqueOrThrow({
      where: { id: positionId },
      select: {
        unitPriceBrl: true,
        calculationStartDate: true,
        asset: { select: { quoteSymbol: true, autoIncome: true } },
      },
    }),
  ]);

  if (plain.lessThan(0)) {
    throw new MonthEditError(negativeMessage);
  }


  const cdi = automatic(position);
  const quantity = plain;

  let totalBrl: Prisma.Decimal;

  if (position.asset.quoteSymbol) {
    if (!position.unitPriceBrl) {
      throw new MonthEditError("A quoted position has no price and cannot be recalculated.");
    }
    totalBrl = quantity.mul(position.unitPriceBrl).toDecimalPlaces(2);
  } else {
    totalBrl = quantity.toDecimalPlaces(2);
  }

  await transaction.position.update({ where: { id: positionId }, data: { quantity, totalBrl } });

  if (cdi) {
    const [result] = await valueCdiPositions(transaction, { where: { id: positionId } });


    if (result?.state === "unavailable" && result.message === WITHDRAWAL_ABOVE_BALANCE) {
      throw new MonthEditError(negativeMessage);
    }
  }

  return { quantity, totalBrl };
}

type PositionForValues = Awaited<ReturnType<typeof findPosition>>;


function parseValues(
  position: PositionForValues,
  referenceDate: Date,
  kind: PositionTransactionKind | TransactionKind,
  input: TransactionInput,
) {
  const occurredOn = parseOccurredOn(input.occurredOn, referenceDate);
  const amount = parseAmount(input.amountBrl);
  let quantity: Prisma.Decimal;
  let unitPriceBrl: Prisma.Decimal | null = null;

  if (!position.asset.quoteSymbol) {
    quantity = amount;
  } else {
    quantity = input.quantity ? parseNonNegativeDecimal(input.quantity, 12, "the quantity") : new Prisma.Decimal(0);

    if (quantity.isZero() && kind !== PositionTransactionKind.INCOME) {
      throw new MonthEditError("Enter the transaction quantity.");
    }

    if (!quantity.isZero() && kind !== PositionTransactionKind.OPENING) {
      unitPriceBrl = input.unitPriceBrl
        ? parseNonNegativeDecimal(input.unitPriceBrl, 8, "the execution price")
        : amount.div(quantity).toDecimalPlaces(8);

      if (quantity.mul(unitPriceBrl).minus(amount).abs().greaterThan(AMOUNT_TOLERANCE.plus(amount.mul("0.000001")))) {
        throw new MonthEditError("Quantity, execution price and amount do not match. Review the fields.");
      }
    }
  }

  return {
    kind: kind as PositionTransactionKind,
    occurredOn,
    quantity,
    unitPriceBrl,
    amountBrl: amount,
    note: input.note?.trim().slice(0, MAX_NOTE_LENGTH) || null,
  };
}

function parseOccurredOn(raw: string, referenceDate: Date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new MonthEditError("Enter the transaction date.");
  }

  const day = new Date(`${raw}T00:00:00.000Z`);
  const today = calendarDay(new Date());

  if (Number.isNaN(day.getTime()) || toDateKey(day) !== raw) {
    throw new MonthEditError("Enter a valid transaction date.");
  }

  if (day < referenceDate || day > lastDayOf(referenceDate)) {
    throw new MonthEditError("The transaction date must fall within the selected reporting month.");
  }

  if (day > today) {
    throw new MonthEditError("The transaction date cannot be in the future.");
  }

  return day;
}

function parseAmount(raw: string) {
  const value = parseDecimal(raw.trim());

  if (!value || !value.greaterThan(0) || value.decimalPlaces() > 2) {
    throw new MonthEditError("Enter a BRL amount greater than zero with at most two decimal places.");
  }

  return value;
}

function parseNonNegativeDecimal(raw: string, maxDecimals: number, field: string) {
  const value = parseDecimal(raw.trim());

  if (!value || value.lessThan(0) || value.decimalPlaces() > maxDecimals) {
    throw new MonthEditError(`Review ${field}.`);
  }

  return value;
}
