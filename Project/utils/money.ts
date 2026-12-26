import { BASE_CURRENCY } from "./currencies";

const RATE_SCALE = 1_000_000n;

/**
 * Converts cents with a rate (base-currency units per 1 foreign unit), rounding half up.
 * Uses BigInt so there is no floating point error, even for large amounts or rates with 6 decimals.
 */
export function convertCents(cents: number, rate: number): number {
  if (!Number.isInteger(cents) || !(rate > 0))
    throw new Error("Invalid amount or rate");
  const scaled = BigInt(Math.round(rate * 1_000_000));
  const product = BigInt(cents) * scaled;
  const sign = product < 0n ? -1n : 1n;
  const abs = product < 0n ? -product : product;
  return Number(sign * ((abs + RATE_SCALE / 2n) / RATE_SCALE));
}

/** What gets stored for a foreign-currency amount. `fx` is required unless the currency is RON. */
export interface FxQuote {
  rate: number;
  rateDate: string;
}

export interface StoredMoney {
  amountCents: number; // always RON
  currency?: string;
  originalAmountCents?: number;
  fxRate?: number;
  fxDate?: string;
}

export function toStoredMoney(
  cents: number,
  currency: string | undefined,
  fx?: FxQuote,
): StoredMoney {
  if (!currency || currency === BASE_CURRENCY) return { amountCents: cents };
  if (!fx) throw new Error(`Exchange rate for ${currency} is missing.`);
  const ron = convertCents(cents, fx.rate);
  if (ron <= 0) throw new Error("The amount is too small to convert.");
  return {
    amountCents: ron,
    currency,
    originalAmountCents: cents,
    fxRate: fx.rate,
    fxDate: fx.rateDate,
  };
}

export function formatMoney(
  cents: number,
  currency: string = BASE_CURRENCY,
): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(
    cents / 100,
  );
}
