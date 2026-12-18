/** Explicit, bounded provider research only: no database, position or valuation writes. */
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { validBondIdentifier } from "../src/modules/portfolio/domain/international-bond";
import { fetchJson, QuoteHttpError } from "../src/modules/quotes/infrastructure/http";

class AuditUsageError extends Error {}

type Provider = "atlantis" | "leeway";
type Fixture = { identifier: string; provider: Provider; payload: unknown };
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const number = (value: unknown) => {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value))) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const date = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return null;
  const day = value.slice(0, 10);
  return Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : null;
};

function inspect({ identifier, provider, payload }: Fixture, asOf: string) {
  const root = record(payload);
  const bond = provider === "atlantis" ? record(root.bond) : root;
  const returnedIdentifier = provider === "atlantis" ? bond.isin : bond.ISIN;
  const price = number(provider === "atlantis" ? bond.price : bond.Price);
  // An update date or file date is not a confirmed observation/trade date.
  const observedDate = date(provider === "atlantis" ? bond.price_asof : bond.LastTradeDate);
  const currency = provider === "atlantis" ? bond.currency : bond.Currency;
  const basis = provider === "atlantis" ? bond.price_type : null;
  const basisStatus = provider === "atlantis" ? bond.price_type_status : null;
  const observation = record(record(bond.observations).price);
  const dateBasis = bond.asof_basis ?? observation.date_basis;
  const dirty = number(bond.dirty_price), clean = number(bond.clean_price), accrued = number(bond.accrued_interest);
  const issues: string[] = [];
  if (returnedIdentifier !== identifier) issues.push("identity-not-confirmed");
  if (price === null || price === 0) issues.push("positive-price-unavailable");
  if (currency !== "USD" && currency !== "EUR") issues.push("currency-not-supported-or-unavailable");
  if (!observedDate) issues.push("observation-date-unavailable");
  else if (observedDate > asOf) issues.push("future-observation");
  else if (Date.parse(asOf) - Date.parse(observedDate) > 7 * 86400000) issues.push("observation-older-than-seven-calendar-days");
  if (typeof dateBasis === "string" && /universe|file/i.test(dateBasis)) issues.push("observation-date-needs-independent-verification");
  if (!["clean", "dirty"].includes(String(basis)) || !["verified", "confirmed"].includes(String(basisStatus))) issues.push("price-basis-not-confirmed");
  if (basis === "clean" && (accrued === null || date(bond.accrued_interest_asof) !== observedDate)) issues.push("dated-accrued-interest-unavailable");
  if (basis === "clean" && bond.cashflow_status !== "contractual") issues.push("accrual-terms-need-independent-verification");
  if (clean !== null && dirty !== null && accrued !== null && Math.abs(clean + accrued - dirty) > 0.00001) issues.push("clean-dirty-accrued-mismatch");
  if (bond.matured === true) issues.push("instrument-matured");
  return { identifier, provider, returnedIdentifier: returnedIdentifier ?? null, price, currency: currency ?? null, observedDate,
    updateDate: provider === "leeway" ? date(bond.UpdateDate) : null, basis: basis ?? null, issues,
    // Technical observations alone do not authorize a financial adapter or data redistribution.
    automaticValuationEnabled: false };
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    live: { type: "boolean" }, provider: { type: "string" }, offline: { type: "string" }, "as-of": { type: "string" },
  } });
  const asOf = values["as-of"] ?? new Date().toISOString().slice(0, 10);
  if (!date(asOf) || asOf.length !== 10) throw new AuditUsageError("Use an ISO date for --as-of.");
  if (values.offline) {
    if (values.live || values.provider || positionals.length) throw new AuditUsageError("Offline mode cannot be combined with live requests.");
    const fixtures: unknown = JSON.parse(await readFile(values.offline, "utf8"));
    if (!Array.isArray(fixtures) || fixtures.length > 100) throw new AuditUsageError("Expected at most 100 offline fixtures.");
    for (const value of fixtures) {
      const fixture = record(value);
      if (typeof fixture.identifier !== "string" || !validBondIdentifier(fixture.identifier) || !["atlantis", "leeway"].includes(String(fixture.provider))) throw new AuditUsageError("Invalid offline fixture.");
      console.log(JSON.stringify(inspect(fixture as Fixture, asOf)));
    }
    return;
  }
  if (!values.live) {
    console.log("Read-only research: --live --provider atlantis|leeway ISIN... (maximum 20), or --offline FILE [--as-of YYYY-MM-DD]. No requests made.");
    return;
  }
  if (!values.provider || !["atlantis", "leeway"].includes(values.provider)) throw new AuditUsageError("Choose --provider atlantis or leeway.");
  const provider = values.provider as Provider;
  const identifiers = [...new Set(positionals)];
  if (!identifiers.length || identifiers.length > 20 || identifiers.some(id => id.length !== 12 || !validBondIdentifier(id))) throw new AuditUsageError("Supply 1–20 checksum-valid ISINs.");
  config({ path: ".env.local", quiet: true });
  if (provider === "leeway" && !process.env.LEEWAY_API_TOKEN) throw new AuditUsageError("Add LEEWAY_API_TOKEN to the ignored .env.local file. No requests made.");
  for (const identifier of identifiers) {
    const url = new URL(provider === "atlantis" ? `https://atlantisdatasolutions.com/v1/bond/${identifier}` : `https://api.leeway.tech/api/v1/public/bond/${identifier}`);
    if (provider === "leeway") url.searchParams.set("apitoken", process.env.LEEWAY_API_TOKEN!);
    try {
      const payload = await fetchJson(url, { headers: { Accept: "application/json" } }, { timeoutMs: 15000, attempts: 1 });
      console.log(JSON.stringify(inspect({ identifier, provider, payload }, asOf)));
    } catch (error) {
      const httpStatus = error instanceof QuoteHttpError ? error.statusCode : null;
      // Never print authenticated URLs, provider error bodies or credentials.
      console.log(JSON.stringify({ identifier, provider, httpStatus, status: httpStatus === 404 ? "not-found" : httpStatus === 401 || httpStatus === 403 ? "access-not-authorized" : "request-failed", automaticValuationEnabled: false }));
      if (httpStatus === 429 || httpStatus === 401 || httpStatus === 403) { process.exitCode = 1; break; }
    }
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof AuditUsageError ? error.message : "Audit stopped. Check the offline file or network. No portfolio data was changed.");
  process.exitCode = 1;
});
