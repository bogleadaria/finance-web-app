import type { Cents, IsoDate } from "./common";

/** Common shape produced by every import adapter. */
export interface Transaction {
  externalId: string; // used to prevent duplicates
  date: IsoDate;
  amountCents: Cents; // positive = money out
  rawMerchant: string;
  currency?: string; // defaults to RON
  /** The full bank text on one line, when it is longer than the merchant (ING puts several lines in one cell). */
  details?: string;
  direction?: "in" | "out"; // 'in' = income. Missing means 'out'. amountCents is always positive.
}

/** users/{uid}/transactions/{id}: imported, kept so they can be deleted on request. */
export interface StoredTransaction extends Transaction {
  importedFrom: "csv" | "sandbox" | "bank";
  ledgerAt?: string; // set once an expense or income was created from it (so deleting that expense does not bring it back)
  matchedExpenseId?: string; // a subscription or bill payment BillBuddy already recorded for the same charge
  sourceId: string; // users/{uid}/importSources/{id}, used to delete everything that came from one source
}
