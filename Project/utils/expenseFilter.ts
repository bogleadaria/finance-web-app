import type { Expense } from "../app/types/expense";

export interface ExpenseFilter {
  from?: string; // "YYYY-MM-DD", inclusive
  to?: string; // inclusive
  categoryId?: string;
  minCents?: number;
  maxCents?: number;
  text?: string;
  source?: Expense["source"];
}

/** Applies every filter that is set. Empty or missing filters match everything. */
export function filterExpenses<T extends Expense>(
  list: T[],
  f: ExpenseFilter,
): T[] {
  const text = f.text?.trim().toLowerCase();
  return list.filter(
    (e) =>
      (!f.from || e.date >= f.from) &&
      (!f.to || e.date <= f.to) &&
      (!f.categoryId || e.categoryId === f.categoryId) &&
      (f.minCents === undefined || e.amountCents >= f.minCents) &&
      (f.maxCents === undefined || e.amountCents <= f.maxCents) &&
      (!f.source || e.source === f.source) &&
      (!text || (e.description ?? "").toLowerCase().includes(text)),
  );
}
