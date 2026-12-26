import { describe, it, expect } from "vitest";
import { filterExpenses } from "./expenseFilter";
import type { Expense } from "../app/types/expense";

const e = (o: Partial<Expense>): Expense => ({
  amountCents: 1000,
  date: "2026-11-10",
  categoryId: "food",
  source: "manual",
  createdAt: "2026-11-10T00:00:00Z",
  ...o,
});
const list = [
  e({ description: "Groceries Lidl", amountCents: 4550, date: "2026-11-02" }),
  e({
    description: "Netflix",
    amountCents: 1599,
    date: "2026-11-10",
    categoryId: "entertainment",
    source: "subscription",
  }),
  e({
    description: "Rent",
    amountCents: 45000,
    date: "2026-10-31",
    categoryId: "housing",
    source: "bill",
  }),
  e({ amountCents: 200, date: "2026-11-15" }),
];

describe("filterExpenses", () => {
  it("returns everything with no filter", () =>
    expect(filterExpenses(list, {})).toHaveLength(4));
  it("date range is inclusive", () => {
    expect(
      filterExpenses(list, { from: "2026-11-02", to: "2026-11-10" }),
    ).toHaveLength(2);
  });
  it("category and source", () => {
    expect(filterExpenses(list, { categoryId: "housing" })).toHaveLength(1);
    expect(filterExpenses(list, { source: "subscription" })).toHaveLength(1);
  });
  it("amount range is inclusive", () => {
    expect(
      filterExpenses(list, { minCents: 1599, maxCents: 4550 }),
    ).toHaveLength(2);
  });
  it("text is case-insensitive and ignores expenses without description", () => {
    expect(filterExpenses(list, { text: "NETFLIX" })).toHaveLength(1);
    expect(filterExpenses(list, { text: "zzz" })).toHaveLength(0);
  });
  it("combines filters with AND", () => {
    expect(
      filterExpenses(list, { from: "2026-11-01", maxCents: 2000 }),
    ).toHaveLength(2);
  });
});
