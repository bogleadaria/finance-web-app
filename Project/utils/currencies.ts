/** The app keeps all budgets and totals in this currency. */
export const BASE_CURRENCY = "RON";

/** RON first, then EUR and USD, then the rest. Every code here is published by BNR. */
export const CURRENCIES = [
  { code: "RON", name: "Romanian leu" },
  { code: "EUR", name: "Euro" },
  { code: "USD", name: "US dollar" },
  { code: "GBP", name: "British pound" },
  { code: "CHF", name: "Swiss franc" },
  { code: "HUF", name: "Hungarian forint" },
  { code: "PLN", name: "Polish zloty" },
  { code: "CZK", name: "Czech koruna" },
  { code: "SEK", name: "Swedish krona" },
  { code: "DKK", name: "Danish krone" },
  { code: "CAD", name: "Canadian dollar" },
] as const;

export const CURRENCY_CODES: string[] = CURRENCIES.map((c) => c.code);
export const isSupportedCurrency = (code: string | undefined): boolean =>
  !!code && CURRENCY_CODES.includes(code);
