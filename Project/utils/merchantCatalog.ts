import data from "./merchantCatalog.json";
import type { CatalogEntry } from "../app/types/catalog";

export interface CatalogItem extends CatalogEntry {
  id: string;
}
export const MERCHANT_CATALOG = data as CatalogItem[];

const NOISE = new Set([
  "CARD",
  "POS",
  "PURCHASE",
  "PAYMENT",
  "PLATA",
  "ONLINE",
  "SRL",
  "SA",
  "LTD",
  "INC",
  "LLC",
  "GMBH",
  "COM",
  "WWW",
  "HTTP",
  "HTTPS",
  "DEBIT",
  "RECURRING",
  "TRANSACTION",
  "REF",
  "ID",
  "TERMINAL",
  "CUMPARARE",
  "COMERCIANT",
  "TRANZACTIE",
  "TRN",
  "NR",
  "ROMANIA",
  "RO",
  "BUCURESTI",
  "CLUJ",
  "IASI",
  "TIMISOARA",
  "EUR",
  "RON",
  "USD",
  "GB",
  "US",
  "IE",
  "NL",
  "LU",
  "CA",
  "DE",
]);

/** "NETFLIX.COM 866-579-7172 CA" -> "NETFLIX". Removes accents, digits, punctuation and bank boilerplate words. */
export function normalizeMerchant(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\+/g, " PLUS ")
    .replace(/[^A-Z]+/g, " ")
    .split(" ")
    .filter((t) => t.length > 1 && !NOISE.has(t))
    .join(" ");
}

const compact = (s: string) => s.replace(/ /g, "");
const ALIASES = MERCHANT_CATALOG.flatMap((c) =>
  c.aliases.map((a) => ({ entry: c, alias: normalizeMerchant(a) })),
)
  .filter((a) => a.alias)
  // longest alias first, so "AMAZON PRIME VIDEO" wins over a shorter one
  .sort((a, b) => b.alias.length - a.alias.length);

/** Finds the catalog service for a bank description, or undefined. */
export function matchCatalog(raw: string): CatalogItem | undefined {
  const n = normalizeMerchant(raw);
  if (!n) return undefined;
  const padded = ` ${n} `;
  const hit =
    ALIASES.find((a) => padded.includes(` ${a.alias} `)) ??
    // descriptions without spaces ("NETFLIXCOM"); only for aliases long enough to be unambiguous
    ALIASES.find(
      (a) =>
        compact(a.alias).length >= 6 && compact(n).includes(compact(a.alias)),
    );
  return hit?.entry;
}
