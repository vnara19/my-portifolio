/** Describe the linked purchase, never infer a cash destination from dates alone. */
export function cashFundingNote(asset: { name: string; ticker?: string | null; quoteSymbol?: string | null; assetType?: string | null }) {
  const fixedIncome = /bond|treasury|cdb|lci|lca|fixed|savings|debenture|cri|cra/i.test(asset.assetType ?? "");
  const symbol = asset.ticker?.trim() || (asset.assetType === "crypto" ? asset.quoteSymbol?.replace(/[-/]?(USD|EUR|BRL)$/, "") : asset.quoteSymbol?.replace(/\.[A-Z]{1,3}$/, ""));
  return (fixedIncome ? asset.name : symbol || asset.name).slice(0, 128);
}
