/** Compact fixed-income labels use the contractual maturity, never a purchase date. */
export function fixedIncomeCashLabel(asset: { name: string; maturityDate?: Date | string | null }) {
  const maturity = asset.maturityDate instanceof Date ? asset.maturityDate.toISOString().slice(0, 10) : asset.maturityDate?.slice(0, 10);
  const name = asset.name.replace(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/g, "").replace(/\b\d{4}-\d{2}-\d{2}\b/g, "").replace(/\s*[·|]\s*(?=[·|]|$)/g, "").replace(/[·|]+\s*$/g, "").trim();
  return `${name}${maturity ? ` · ${maturity.split("-").reverse().join("/")}` : ""}`.slice(0, 128);
}
/** Describe the linked purchase, never infer a cash destination from dates alone. */
export function cashFundingNote(asset: { name: string; ticker?: string | null; quoteSymbol?: string | null; assetType?: string | null; maturityDate?: Date | string | null }) {
  const fixedIncome = /bond|treasury|cdb|lci|lca|fixed|savings|debenture|cri|cra/i.test(asset.assetType ?? "");
  const symbol = asset.ticker?.trim() || (asset.assetType === "crypto" ? asset.quoteSymbol?.replace(/[-/]?(USD|EUR|BRL)$/, "") : asset.quoteSymbol?.replace(/\.[A-Z]{1,3}$/, ""));
  return (fixedIncome ? fixedIncomeCashLabel(asset) : symbol || asset.name).slice(0, 128);
}
