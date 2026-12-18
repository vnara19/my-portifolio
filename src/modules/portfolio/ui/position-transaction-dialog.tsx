"use client";
import { useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";


/** Record a contribution, withdrawal, opening balance or return. Cash amounts and market values are distinct; infer only a missing quantity, price or amount. */

import { BRAZILIAN_DEBT_PRODUCTS, brazilianFixedIncomeSchema, type BrazilianFixedIncome } from "../domain/brazilian-fixed-income";
import { englishLabel } from "@/lib/english-labels";

import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, useTransition, type ReactNode } from "react";

import { addTransactionAction, updateTransactionAction, type EditActionResult } from "./cash-aware-actions";
import { DatePicker } from "@/components/ui/date-picker";
import { Picker } from "@/components/ui/picker";
import { cn } from "@/lib/utils";
import { FlowHeading, FlowSteps } from "@/modules/portfolio/ui/flow-steps";
import {
  resolveMovement,
  TRANSACTION_KINDS,
  TRANSACTION_LABELS,
  type MovementMode,
  type StoredTransactionKind,
  type TotalTarget,
  type TransactionKind,
  type TrioField,
} from "@/modules/portfolio/domain/position-transactions";
import { formatMonthCompact, parseLocaleNumber, normalizeLocaleNumberInput } from "@/modules/portfolio/presentation/portfolio-format";
import {
  backdropClass,
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/modules/portfolio/ui/edit-dialogs";


export type TransactionTarget = {
  positionId: string;
  assetName: string;

  quoteSymbol: string | null;
  quantity: number;

  unitPriceBrl: number | null;
  totalBrl: number;

  autoIncome?: boolean;
};


export type TransactionEdit = {
  id: string;
  kind: StoredTransactionKind;
  fixedIncomePurchase?: { quantity: string | null; contract: BrazilianFixedIncome; maturityDate: string };
  occurredOn: string;
  quantity: number;
  unitPriceBrl: number | null;
  amountBrl: number;
  note: string | null;
};

export type TransactionMonth = {
  id: string;
  label: string;

  firstDay: string;
  lastDay: string;
};

const KIND_HINTS: Record<TransactionKind, string> = {
  CONTRIBUTION: "new capital added",
  WITHDRAWAL: "money removed from this investment",
  INCOME: "investment return",
};

const MODE_OPTIONS = [
  { value: "operation", label: "By transaction amount" },
  { value: "total", label: "By New Position Total" },
];

const popupClass =
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(540px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none transition-[scale,opacity] duration-150 ease-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0";

export function PositionTransactionDialog({
  open,
  onOpenChange,
  target,
  edit = null,
  formKey,
  month,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;

  target: TransactionTarget | null;
  edit?: TransactionEdit | null;
  formKey: number;
  month: TransactionMonth;
  onSaved: (result: EditActionResult) => void;
}) {


  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClass} />
        <Dialog.Popup className={popupClass} data-testid="transaction-form">
          {target ? (
            <TransactionForm
              key={formKey}
              target={target}
              edit={edit}
              month={month}
              onSaved={(result) => {
                onSaved(result);
                onOpenChange(false);
              }}
            />
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function TransactionForm({
  target,
  edit,
  month,
  onSaved,
}: {
  target: TransactionTarget;
  edit: TransactionEdit | null;
  month: TransactionMonth;
  onSaved: (result: EditActionResult) => void;
}) {
 const { formatPriceBrl, formatBrl } = useFormatters();

 const tr = useT();

  const quoted = target.quoteSymbol !== null;
  const dollars = target.quoteSymbol === "USD";
  const opening = edit?.kind === "OPENING";

  const editDelta = edit ? (edit.kind === "WITHDRAWAL" ? -edit.quantity : edit.quantity) : 0;
  const before = { quantity: (quoted ? target.quantity : target.totalBrl) - editDelta, marketPrice: target.unitPriceBrl };
  const [step, setStep] = useState(edit ? 1 : 0);
  const [kindSelected, setKindSelected] = useState(Boolean(edit));
  const [modeSelected, setModeSelected] = useState(Boolean(edit));
  const [kind, setKind] = useState<StoredTransactionKind>(edit?.kind ?? "CONTRIBUTION");
  const [mode, setMode] = useState<MovementMode>("operation");
  const [totalTarget, setTotalTarget] = useState<TotalTarget>("quantity");
  const [day, setDay] = useState(edit?.occurredOn ?? month.lastDay);
  const [texts, setTexts] = useState({
    quantity: edit && quoted && edit.quantity > 0 ? formatNumber(edit.quantity, 12) : "",
    unitPrice: edit?.unitPriceBrl ? formatNumber(edit.unitPriceBrl, 8) : "",
    amount: edit ? formatNumber(edit.amountBrl, 2) : "",
    total: "",
  });
  const [order, setOrder] = useState<TrioField[]>(() =>
    edit
      ? (["amount", "unitPrice", "quantity"] as TrioField[]).filter((field) =>
          field === "quantity" ? quoted && edit.quantity > 0 : field === "unitPrice" ? Boolean(edit.unitPriceBrl) : true,
        )
      : [],
  );
  const [purchaseQuantity, setPurchaseQuantity] = useState(edit?.fixedIncomePurchase?.quantity ?? "");
  const normalizedQuantity = normalizeLocaleNumberInput(purchaseQuantity);
  const [contract, setContract] = useState(edit?.fixedIncomePurchase?.contract);
  const [maturity, setMaturity] = useState(edit?.fixedIncomePurchase?.maturityDate ?? "");
  const fixedTerms = contract ? brazilianFixedIncomeSchema.required({ purchaseQuantity: true }).safeParse({
    ...contract, rate: normalizeLocaleNumberInput(contract.rate), purchaseQuantity: normalizedQuantity,
  }) : null;
  const today = new Date().toISOString().slice(0, 10);
  const dateValid = contract ? Boolean(day >= "2000-01-01" && day <= today && maturity > day) : day >= month.firstDay && day <= month.lastDay;
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  const typed = {
    quantity: order.includes("quantity") ? parseLocaleNumber(texts.quantity) : null,
    unitPrice: order.includes("unitPrice") ? parseLocaleNumber(texts.unitPrice) : null,
    amount: order.includes("amount") ? parseLocaleNumber(texts.amount) : null,
    total: parseLocaleNumber(texts.total),
  };
  const plan = resolveMovement({ kind, mode, totalTarget, quoted, current: before, typed, order });
  const marketPrice = target.unitPriceBrl ?? 0;
  const marketBefore = quoted ? before.quantity * marketPrice : before.quantity;
  const marketAfter = quoted ? plan.after * marketPrice : plan.after;
  const unit = dollars ? "US$" : "un.";
  const sign = plan.kind === "WITHDRAWAL" ? "−" : "+";

  const type = (field: TrioField, text: string) => {
    setTexts((current) => ({ ...current, [field]: text }));
    setOrder((current) =>
      text.trim() === "" ? current.filter((entry) => entry !== field) : [field, ...current.filter((entry) => entry !== field)],
    );
  };


  const shown = (field: TrioField) => {
    if (order.includes(field)) {
      return texts[field];
    }

    const value = field === "quantity" ? plan.quantity : field === "unitPrice" ? plan.unitPrice : plan.amount;
    return value !== null && value > 0 ? formatNumber(value, field === "amount" ? 2 : field === "unitPrice" ? 8 : 12) : "";
  };
  const badge = (field: TrioField) =>
    order.includes(field)
      ? null
      : plan.computed.includes(field)
        ? "Calculated"
        : field === "unitPrice" && plan.suggestedPrice
          ? "monthly quote"
          : null;

  const save = () =>
    startSaving(async () => {
      setError(null);
      const transaction = {
        positionId: target.positionId,
        kind: (plan.kind === "OPENING" ? "CONTRIBUTION" : plan.kind) as TransactionKind,
        occurredOn: day,
        quantity: quoted && plan.quantity ? String(plan.quantity) : null,
        unitPriceBrl: quoted && plan.quantity && plan.unitPrice ? String(plan.unitPrice) : null,
        amountBrl: String(plan.amount),
        note: edit?.note ?? null,
      };
      const result = edit
        ? await updateTransactionAction({ monthId: month.id, transactionId: edit.id, transaction, ...(fixedTerms?.success ? { fixedIncome: { contract: fixedTerms.data, maturityDate: maturity } } : {}) })
        : await addTransactionAction({ monthId: month.id, transaction });

      if (result.ok) {
        onSaved(result);
      } else {
        setError(result.message);
      }
    });

  const canSave = !plan.issue && plan.amount !== null && plan.amount > 0 && dateValid && (!contract || (fixedTerms?.success && (contract.indexer === "CDI" || Number(fixedTerms.data.rate) <= 100))) && !isSaving;
  const showIssue = plan.issue !== null && (order.length > 0 || texts.total.trim() !== "");

  return (
    <>
      <header className="flex items-start gap-4 border-b border-border/70 px-5 pt-5 pb-4 sm:px-6">
        <div className="min-w-0">
          <Dialog.Title className="truncate text-base font-semibold tracking-[-0.02em]">
            {edit ? tr("Edit Transaction") : tr("Transactions {0}", {"0": String(target.assetName)})}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-xs leading-5 text-muted-foreground">
            {edit ? `${target.assetName} · ` : ""}
            {tr(englishLabel(month.label))}
            {quoted && target.unitPriceBrl ? tr(" · monthly quote {0}", {"0": String(formatPriceBrl(target.unitPriceBrl))}) : ""}
          </Dialog.Description>
        </div>
        <Dialog.Close
          aria-label={tr("Close")}
          className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <XIcon aria-hidden="true" size={14} weight="bold" />
        </Dialog.Close>
      </header>

      <FlowSteps steps={edit ? ["Values", "Review"] : ["Transaction", "Values", "Review"]} current={edit ? step - 1 : step} />
      <div className="min-h-[min(20rem,42dvh)] flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        {step === 0 ? <>
          <FlowHeading title={edit ? "Which transaction would you like to correct?" : "What happened to this position?"} description={tr("Choose the transaction. The next step adapts to your selection.")} />
          {opening ? <p className="text-sm text-foreground">{tr("Opening balance correction")}</p> : <Field label={tr("Transaction")}>
            <Picker
              aria-label={tr("Transaction type")}
              options={TRANSACTION_KINDS.filter((option) => !(target.autoIncome && option === "INCOME" && edit?.kind !== "INCOME")).map((option) => ({ value: option, label: TRANSACTION_LABELS[option], hint: KIND_HINTS[option] }))}
              value={kindSelected ? kind : null}
              onValueChange={(next) => { setKind(next as TransactionKind); setKindSelected(true); }}
              placeholder={tr("Choose the transaction")}
            />
          </Field>}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground"><span>{tr("Balance before the transaction")}</span><span className="font-mono text-foreground">{formatBrl(marketBefore)}{quoted ? ` · ${formatNumber(before.quantity, 8)} ${unit}` : ""}</span></div>
        </> : step === 1 ? <>
          <FlowHeading title={tr("Enter the values {0}", {"0": String(kind === "WITHDRAWAL" ? "for the withdrawal" : kind === "INCOME" ? "for the return" : opening ? "for the opening balance" : "for the purchase")})} description={edit?.fixedIncomePurchase ? "Review the purchase and contract details." : "Enter the details you have. The application calculates the rest and highlights any mismatch."} />
          {edit ? null : <Field label={tr("How would you like to enter this?")}>
            <Picker
              aria-label={tr("Entry method")}
              options={MODE_OPTIONS}
              value={modeSelected ? mode : null}
              onValueChange={(next) => { setMode(next as MovementMode); setModeSelected(true); }}
              placeholder={tr("Choose how to enter values")}
            />
          </Field>}
          {edit ? <p className="mt-3 text-sm font-medium">{quoted && kind === "CONTRIBUTION" ? tr("Buy") : quoted && kind === "WITHDRAWAL" ? tr("Sell") : kind === "INCOME" ? tr("Income / Dividend") : TRANSACTION_LABELS[kind]}</p> : null}
          {modeSelected ? <div className="mt-5 space-y-4">
        {mode === "total" ? (
          <div className="space-y-2">
            {quoted ? (
              <Field label={tr("New total in")}>
                <Picker
                  aria-label={tr("New total in")}
                  options={[
                    { value: "quantity", label: dollars ? "US dollars" : "Quantity" },
                    { value: "marketValue", label: "Market value (BRL)" },
                  ]}
                  value={totalTarget}
                  onValueChange={(next) => setTotalTarget(next as TotalTarget)}
                />
              </Field>
            ) : null}
            <Field
              label={
                !quoted
                  ? "New balance (BRL)"
                  : totalTarget === "marketValue"
                    ? "New market value (BRL)"
                    : dollars
                      ? "New balance (USD)"
                      : "New quantity"
              }
            >
              <NumberInput
                label={tr("New position total")}
                value={texts.total}
                onChange={(text) => setTexts((current) => ({ ...current, total: text }))}
              />
            </Field>
          </div>
        ) : null}

        {quoted ? (
          <div className="grid grid-cols-2 gap-3">
            {mode === "operation" ? (
              <TrioInput
                label={dollars ? "US dollars (USD)" : plan.kind === "INCOME" ? "Quantity received" : "Quantity"}
                aria="Transaction quantity"
                value={shown("quantity")}
                badge={badge("quantity")}
                onChange={(text) => type("quantity", text)}
              />
            ) : (
              <ReadOnlyValue
                label={dollars ? "Transaction amount in USD" : "Transaction quantity"}
                value={plan.quantity ? formatNumber(plan.quantity, 12) : "—"}
                badge="Calculated"
              />
            )}
            {opening ? null : (
              <TrioInput
                label={dollars ? "Execution exchange rate (BRL)" : "Execution price (BRL)"}
                aria="Execution price"
                value={shown("unitPrice")}
                badge={badge("unitPrice")}
                onChange={(text) => type("unitPrice", text)}
              />
            )}
            {mode === "operation" ? (
              <TrioInput
                label={
                  plan.kind === "WITHDRAWAL"
                    ? "Amount received (BRL)"
                    : plan.kind === "INCOME"
                      ? "Return amount (BRL)"
                      : opening
                        ? "Amount (BRL)"
                        : "Amount paid (BRL)"
                }
                aria="Transaction amount"
                value={shown("amount")}
                badge={badge("amount")}
                onChange={(text) => type("amount", text)}
              />
            ) : (
              <ReadOnlyValue label={tr("Transaction amount")} value={plan.amount ? formatBrl(plan.amount) : "—"} badge="Calculated" />
            )}
          </div>
        ) : mode === "operation" ? (
          <Field
            label={
              plan.kind === "WITHDRAWAL"
                ? "Withdrawal amount (BRL)"
                : plan.kind === "INCOME"
                  ? "Return amount (BRL)"
                  : opening
                    ? "Opening balance (BRL)"
                    : edit?.fixedIncomePurchase ? "Total Invested (BRL)" : "Contribution amount (BRL)"
            }
          >
            <NumberInput label={tr("Transaction amount")} value={texts.amount} onChange={(text) => type("amount", text)} />
          </Field>
        ) : null}

        {contract ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr("Quantity Purchased")}><NumberInput label={tr("Quantity Purchased")} value={purchaseQuantity} onChange={setPurchaseQuantity} /></Field>
            <Field label={tr("Product")}><Picker aria-label={tr("Product")} value={contract.product} options={BRAZILIAN_DEBT_PRODUCTS.map(value => ({value, label: value}))} onValueChange={value => setContract({...contract, product: value as BrazilianFixedIncome["product"]})} /></Field>
            <Field label={tr("Issuer")}><input aria-label={tr("Issuer")} className={inputClass} maxLength={40} value={contract.issuer} onChange={event => setContract({...contract, issuer: event.target.value})} /></Field>
            <Field label={tr("Purchase Date")}><DatePicker aria-label={tr("Purchase Date")} value={day} min="2000-01-01" max={today} onChange={setDay} /></Field>
            <Field label={tr("Maturity Date")}><DatePicker aria-label={tr("Maturity Date")} value={maturity} min={day} onChange={setMaturity} /></Field>
            <Field label={tr("Return Type")}><Picker aria-label={tr("Return Type")} value={contract.indexer} options={[{value:"CDI",label:"Floating Rate · CDI"},{value:"PRE",label:"Fixed Rate"},{value:"IPCA",label:"Inflation-Linked · IPCA"}]} onValueChange={value => setContract({...contract, indexer: value as BrazilianFixedIncome["indexer"], rate: ""})} /></Field>
            <Field label={contract.indexer === "CDI" ? "Percentage of CDI (%)" : contract.indexer === "IPCA" ? "Annual Yield Above IPCA (%)" : "Annual Yield (%)"}><NumberInput label={tr("Contracted Rate")} value={contract.rate} onChange={rate => setContract({...contract, rate})} /></Field>
          </div>
        ) : null}

        {quoted && plan.kind === "INCOME" && mode === "operation" ? (
          <p className="text-[11px] leading-5 text-muted-foreground">{tr("Without a quantity, the return is cash received, such as dividends: it is recorded without creating units.")}</p>
        ) : null}


            {plan.kind !== kind ? <p className="text-xs leading-5 text-warning-foreground">{tr("The new total is") + " "}{plan.kind === "WITHDRAWAL" ? tr("lower") : tr("higher")}{tr("than the current balance. This transaction will be recorded as") + " "}{TRANSACTION_LABELS[plan.kind].toLocaleLowerCase("en-GB")}.</p> : null}
          </div> : null}
        </> : <>
          <FlowHeading title={tr("Review the transaction")} description={tr("Cash movements and market value are shown separately. You can go back to adjust values before recording.")} />
        <section
          aria-label={tr("Preview")}
          data-testid="transaction-preview"
          className="grid gap-4 border-y border-border/60 py-5 sm:grid-cols-3"
        >
          {edit ? null : <PreviewCell title={tr("Before")} lines={[quoted ? `${formatNumber(before.quantity, 8)} ${unit}` : null, formatBrl(marketBefore)]} />}
          <PreviewCell
            title={TRANSACTION_LABELS[plan.kind]}
            tone={plan.kind === "WITHDRAWAL" ? "down" : "up"}
            note={quoted && plan.quantity && plan.unitPrice ? `${formatPriceBrl(plan.unitPrice)} per ${dollars ? "US dollar" : "unit"}` : undefined}
            lines={[
              quoted && plan.quantity
                ? `${sign}${formatNumber(plan.quantity, 8)} ${unit}`
                : plan.cashIncome
                  ? "without units"
                  : null,
              plan.amount ? `${sign}${formatBrl(plan.amount)}` : "—",
            ]}
          />
          {edit ? null : <PreviewCell
            title={tr("After")}
            lines={[quoted ? `${formatNumber(Math.max(plan.after, 0), 8)} ${unit}` : null, formatBrl(Math.max(marketAfter, 0))]}
            note={quoted ? "using the monthly quote" : undefined}
          />}
        </section>

          {contract ? <p className="mt-5 text-xs text-muted-foreground">{contract.product} · {contract.issuer} · {contract.rate}% {contract.indexer === "CDI" ? tr("of CDI") : contract.indexer === "IPCA" ? tr("above IPCA") : tr("per year")} · {purchaseQuantity} {" " + tr("units")}<br />{tr("Purchase Date") + " "}{day.split("-").reverse().join("/")} {" " + tr("· Maturity Date") + " "}{maturity.split("-").reverse().join("/")}</p> : <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label={tr("Transaction date")}><DatePicker aria-label={tr("Transaction date")} value={day} min={month.firstDay} max={month.lastDay} onChange={setDay} /></Field>
          </div>}
        </>}
        {step === 1 && showIssue ? <p role="status" data-testid="transaction-issue" className="mt-4 text-xs leading-5 text-warning-foreground">{plan.issue}</p> : null}
        {error ? <p role="alert" className="mt-4 text-xs text-destructive">{tr.error(error)}</p> : null}
      </div>

      <footer className="flex items-center gap-2 border-t border-border/70 bg-background/30 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
        <span className="hidden text-[11px] text-muted-foreground sm:inline">{tr("Step") + " "}{edit ? step : step + 1} {" " + tr("of") + " "}{edit ? 2 : 3}</span>

        <div className="ml-auto flex items-center gap-2">
          {step === 0 || (edit && step === 1) ? <Dialog.Close className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close> : <button type="button" onClick={() => setStep(step - 1)} disabled={isSaving} className={secondaryButtonClass}>{tr("Back")}</button>}
          {step < 2 ? <button type="button" onClick={() => setStep(step + 1)} disabled={step === 0 ? !kindSelected && !opening : !modeSelected || !canSave} className={primaryButtonClass}>
            {step === 1 ? tr("Review transaction") : tr("Continue")}
          </button> : <button type="button" onClick={save} disabled={!canSave} className={primaryButtonClass}>
            {isSaving ? tr("Saving…") : edit ? tr("Save Changes") : tr("Record {0}", {"0": String(TRANSACTION_LABELS[plan.kind].toLocaleLowerCase("en-GB"))})}
          </button>}
        </div>
      </footer>
    </>
  );
}

function TrioInput({
  label,
  aria,
  value,
  badge,
  onChange,
}: {
  label: string;
  aria: string;
  value: string;
  badge: string | null;
  onChange: (text: string) => void;
}) {
 const tr = useT();

  return (
    <LabeledValue label={tr(englishLabel(label))} badge={badge}>
      <NumberInput label={aria} value={value} onChange={onChange} computed={badge !== null} />
    </LabeledValue>
  );
}

function ReadOnlyValue({ label, value, badge }: { label: string; value: string; badge: string }) {
 const tr = useT();

  return (
    <LabeledValue label={tr(englishLabel(label))} badge={badge}>
      <p
        aria-label={tr(englishLabel(label))}
        className="flex h-9 items-center justify-end rounded-lg border border-dashed border-border px-2.5 font-mono text-xs text-muted-foreground"
      >
        {value}
      </p>
    </LabeledValue>
  );
}

function LabeledValue({ label, badge, children }: { label: string; badge: string | null; children: ReactNode }) {
 const tr = useT();

  return (
    <div>
      <span className="mb-1 flex items-center justify-between gap-2 text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
        <span className="truncate">{tr(englishLabel(label))}</span>
        {badge ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 text-[9px] tracking-normal text-primary normal-case">
            {badge}
          </span>
        ) : null}
      </span>
      {children}
    </div>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  computed = false,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  computed?: boolean;
}) {
 const tr = useT();

  const invalid = value.trim() !== "" && parseLocaleNumber(value) === null;

  return (
    <input
      inputMode="decimal"
      aria-label={tr(englishLabel(label))}
      aria-invalid={invalid}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        inputClass,
        "text-right font-mono",
        computed && "border-dashed text-muted-foreground",
        invalid && "border-destructive",
      )}
    />
  );
}

function PreviewCell({
  title,
  lines,
  tone,
  note,
}: {
  title: string;
  lines: (string | null)[];
  tone?: "up" | "down";
  note?: string;
}) {
 const tr = useT();

  return (
    <div className="min-w-0">
      <p
        className={cn(
          "text-[10px] font-semibold tracking-[0.08em] uppercase",
          tone === "down" ? "text-chart-down" : tone === "up" ? "text-chart-up" : "text-muted-foreground",
        )}
      >
        {tr(title)}
      </p>
      {lines
        .filter((line): line is string => line !== null)
        .map((line) => (
          <p key={line} className="mt-1 break-words font-mono text-sm text-foreground">
            {line}
          </p>
        ))}
      {note ? <p className="mt-0.5 text-[9px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}

const FORMATS = new Map<number, Intl.NumberFormat>();

function formatNumber(value: number, digits: number) {
  let format = FORMATS.get(digits);

  if (!format) {
    format = new Intl.NumberFormat("en-GB", { maximumFractionDigits: digits, useGrouping: false });
    FORMATS.set(digits, format);
  }

  return format.format(value);
}


export function transactionMonthOf(id: string, referenceDate: Date, label?: string): TransactionMonth {
  const first = referenceDate.toISOString().slice(0, 10);
  const last = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return {
    id,
    label: label ?? formatMonthCompact(referenceDate),
    firstDay: first,
    lastDay: today < last ? (today < first ? first : today) : last,
  };
}
