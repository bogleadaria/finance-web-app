import { describe, it, expect } from "vitest";
import {
  spendingInMonth,
  spendingByCategory,
  lastMonths,
  monthlyTrend,
  activeSubscriptionCost,
  billsSummary,
  upcomingBills,
  upcomingSubscriptions,
  daysUntil,
  spendingBySource,
  monthRange,
  shiftMonth,
  cashflowTrend,
  browsableMonths,
  clampMonth,
} from "./dashboard";
import type { Bill, Expense, Subscription } from "../app/types";

const exp = (o: Partial<Expense>): Expense => ({
  amountCents: 1000,
  date: "2026-11-10",
  categoryId: "food",
  source: "manual",
  createdAt: "",
  ...o,
});
const bill = (o: Partial<Bill>): Bill => ({
  name: "Rent",
  cycle: "monthly",
  nextDueDate: "2026-11-20",
  categoryId: "housing",
  status: "active",
  createdAt: "",
  ...o,
});
const sub = (o: Partial<Subscription>): Subscription => ({
  name: "Netflix",
  amountCents: 1200,
  cycle: "monthly",
  nextDueDate: "2026-11-20",
  categoryId: "entertainment",
  status: "active",
  source: "manual",
  createdAt: "",
  ...o,
});

describe("spending", () => {
  const list = [
    exp({ amountCents: 500 }),
    exp({ amountCents: 700, categoryId: "transport" }),
    exp({ amountCents: 300, date: "2026-10-31" }),
    exp({ amountCents: 200 }),
  ];
  it("sums only the given month", () =>
    expect(spendingInMonth(list, "2026-11")).toBe(1400));
  it("groups by category, biggest first", () => {
    expect(spendingByCategory(list, "2026-11").map((c) => c.cents)).toEqual([
      700, 700,
    ]);
  });
  it("trend covers the last N months across a year boundary, with zeros", () => {
    expect(lastMonths("2026-02", 4)).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(monthlyTrend(list, "2026-11", 2)).toEqual([
      { month: "2026-10", cents: 300 },
      { month: "2026-11", cents: 1400 },
    ]);
  });
});

describe("subscriptions", () => {
  it("cost ignores cancelled and normalizes cycles", () => {
    const r = activeSubscriptionCost([
      sub({}),
      sub({ amountCents: 12000, cycle: "yearly" }),
      sub({ status: "cancelled" }),
    ]);
    expect(r).toEqual({ monthlyCents: 2200, yearlyCents: 26400, count: 2 });
  });
  it("upcoming list is sorted and skips cancelled", () => {
    const r = upcomingSubscriptions([
      sub({ name: "B", nextDueDate: "2026-12-01" }),
      sub({ name: "A" }),
      sub({ name: "X", status: "cancelled" }),
    ]);
    expect(r.map((s) => s.name)).toEqual(["A", "B"]);
  });
});

describe("bills", () => {
  it("summarises paid and still due", () => {
    const r = billsSummary(
      [
        bill({ expectedAmountCents: 45000 }),
        bill({ nextDueDate: "2026-10-05", expectedAmountCents: 3000 }),
        bill({}),
        bill({ nextDueDate: "2026-12-01" }),
        bill({ status: "cancelled" }),
      ],
      [
        exp({ source: "bill", amountCents: 8000 }),
        exp({ source: "bill", amountCents: 100, date: "2026-10-02" }),
        exp({ source: "manual" }),
      ],
      "2026-11",
    );
    expect(r).toEqual({
      paidCents: 8000,
      paidCount: 1,
      dueCents: 48000,
      dueCount: 3,
      dueWithoutEstimate: 1,
    });
  });
  it("flags overdue bills and sorts by date", () => {
    const r = upcomingBills(
      [
        bill({ name: "Later" }),
        bill({ name: "Old", nextDueDate: "2026-11-01" }),
        bill({ name: "Today", nextDueDate: "2026-11-10" }),
      ],
      "2026-11-10",
    );
    expect(r.map((b) => [b.name, b.overdue])).toEqual([
      ["Old", true],
      ["Today", false],
      ["Later", false],
    ]);
  });
});

describe("daysUntil", () => {
  it("counts days", () => {
    expect(daysUntil("2026-11-12", "2026-11-10")).toBe(2);
    expect(daysUntil("2026-11-10", "2026-11-10")).toBe(0);
    expect(daysUntil("2026-11-08", "2026-11-10")).toBe(-2);
  });
});

describe("foreign currencies on the dashboard", () => {
  const toRon = (cents: number, cur: string | undefined) =>
    cur === "EUR" ? Math.round(cents * 5) : cents;
  it("converts subscription cost to RON", () => {
    const r = activeSubscriptionCost(
      [
        sub({ amountCents: 1000, currency: "EUR" }),
        sub({ amountCents: 500, currency: "RON" }),
      ],
      toRon,
    );
    expect(r.monthlyCents).toBe(5500);
  });
  it("converts bill estimates to RON", () => {
    const r = billsSummary(
      [bill({ expectedAmountCents: 1000, currency: "EUR" })],
      [],
      "2026-11",
      toRon,
    );
    expect(r.dueCents).toBe(5000);
  });
});

describe("spendingBySource", () => {
  it("splits the month by source", () => {
    const r = spendingBySource(
      [
        exp({ amountCents: 100 }),
        exp({ source: "bill", amountCents: 200 }),
        exp({ source: "subscription", amountCents: 400 }),
        exp({ amountCents: 900, date: "2026-10-01" }),
      ],
      "2026-11",
    );
    expect(r).toEqual({
      manual: 100,
      bill: 200,
      subscription: 400,
      imported: 0,
    });
  });
});

describe("month helpers", () => {
  it("monthRange spans years", () =>
    expect(monthRange("2025-11", "2026-02")).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]));
  it("shiftMonth moves across years both ways", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("cashflowTrend sums in and out per month", () => {
    expect(
      cashflowTrend(
        [
          exp({ amountCents: 100 }),
          exp({ date: "2026-10-02", amountCents: 50 }),
        ],
        [{ date: "2026-11-01", amountCents: 900 }],
        "2026-11",
        2,
      ),
    ).toEqual([
      { month: "2026-10", inCents: 0, outCents: 50 },
      { month: "2026-11", inCents: 900, outCents: 100 },
    ]);
  });
});

describe("browsableMonths", () => {
  it("starts at the oldest expense or income month", () => {
    expect(
      browsableMonths(
        ["2026-11-03", "2025-08-14", "2026-01-01"],
        "2026-11",
        "2026-12",
      ),
    ).toEqual({ min: "2025-08", max: "2026-12" });
  });
  it("starts at the current month when there is no history", () => {
    expect(browsableMonths([], "2026-11", "2026-12")).toEqual({
      min: "2026-11",
      max: "2026-12",
    });
  });
  it("ignores future dates for the start", () => {
    expect(browsableMonths(["2027-03-01"], "2026-11", "2026-12").min).toBe(
      "2026-11",
    );
  });
  it("clampMonth keeps a month inside the range", () => {
    expect(clampMonth("2020-01", "2025-08", "2026-12")).toBe("2025-08");
    expect(clampMonth("2030-01", "2025-08", "2026-12")).toBe("2026-12");
    expect(clampMonth("2026-02", "2025-08", "2026-12")).toBe("2026-02");
  });
});
