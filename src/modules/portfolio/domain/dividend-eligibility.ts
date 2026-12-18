/** Issuer-reviewed accumulating share classes and physical-metal products.
 * Unknown stocks/funds remain eligible for a coverage check, never inferred non-payers. */
const nonDistributingListings = new Set(["UETW.DE", "XDWT.DE", "CSH2.PA", "EGLN.L", "PPFD.SG", "EXUS.DE", "VUAA.DE", "XMEU.DE", "XMEU.MU", "V50A.DE", "VWCE.DE", "EUNA.DE"]);
export function dividendCoverageApplies(asset: { name: string; quoteSymbol: string | null }) {
  return !nonDistributingListings.has(asset.quoteSymbol?.toUpperCase() ?? "") && !/\b(accumulating|accumulation|thesaurierend)\b|\b(ETF|UCITS|fund)\b.*\bacc\b|\bacc\b.*\b(ETF|UCITS|fund)\b|\bphysical (gold|silver|platinum|palladium)\b/i.test(asset.name);
}
