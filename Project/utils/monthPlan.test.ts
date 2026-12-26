import { describe, it, expect } from "vitest";
import {
  buildMonthPlan,
  fixedCostShare,
  netCents,
  type PlanInput,
} from "./monthPlan";
import type { Bill, Expense, Subscription } from "../app/types";

const exp = (o: Partial<Expense>): Expense => ({
  amountCents: 1000,
  date: "2026-11-03",
  categoryId: "food",
  source: "manual",
  createdAt: "",
  ...o,
});
const bill = (o: Partial<Bill> & { id?: string }): Bill & { id: string } => ({
  id: "b1",
  name: "Rent",
  cycle: "monthly",
  nextDueDate: "2026-11-20",
  categoryId: "housing",
  status: "active",
  createdAt: "",
  ...o,
});
const sub = (
  o: Partial<Subscription> & { id?: string },
): Subscription & { id: string } => ({
  id: "s1",
  name: "Netflix",
  amountCents: 5000,
  cycle: "monthly",
  nextDueDate: "2026-11-25",
  categoryId: "entertainment",
  status: "active",
  source: "manual",
  createdAt: "",
  ...o,
});
const base = (o: Partial<PlanInput> = {}): PlanInput => ({
  today: "2026-11-10",
  budgetCents: 300000,
  expenses: [],
  bills: [],
  subscriptions: [],
  toRon: (c) => c,
  ...o,
});

describe("buildMonthPlan", () => {
  it("subtracts expenses, bills and subscriptions (paid and coming) from the budget", () => {
    const p = buildMonthPlan(
      base({
        expenses: [
          exp({ amountCents: 20000 }),
          exp({ source: "bill", amountCents: 30000 }),
          exp({ source: "subscription", amountCents: 5000 }),
        ],
        bills: [bill({ expectedAmountCents: 100000 })],
        subscriptions: [sub({ amountCents: 4000 })],
      }),
    );
    expect(p.spentCents).toBe(55000);
    expect(p.comingBillsCents).toBe(100000);
    expect(p.comingSubscriptionsCents).toBe(4000);
    expect(p.expectedCents).toBe(159000);
    expect(p.freeCents).toBe(300000 - 159000);
  });

  it("does not count last month, nor a bill that was already paid (its due date moved to next month)", () => {
    const p = buildMonthPlan(
      base({
        expenses: [exp({ date: "2026-10-30", amountCents: 99999 })],
        bills: [
          bill({ nextDueDate: "2026-12-20", expectedAmountCents: 100000 }),
        ],
      }),
    );
    expect(p.spentCents).toBe(0);
    expect(p.comingCents).toBe(0);
  });

  it("counts an overdue bill from an earlier month once, and flags it", () => {
    const p = buildMonthPlan(
      base({
        bills: [
          bill({ nextDueDate: "2026-10-05", expectedAmountCents: 40000 }),
        ],
      }),
    );
    // Oct 5 (overdue, will be paid now) and Nov 5 (overdue too: it is before today, Nov 10)
    expect(p.comingItems.map((i) => [i.date, i.overdue])).toEqual([
      ["2026-10-05", true],
      ["2026-11-05", true],
    ]);
    expect(p.comingBillsCents).toBe(80000);
  });

  it("counts every charge of a weekly subscription left in the month", () => {
    const p = buildMonthPlan(
      base({
        subscriptions: [
          sub({
            cycle: "weekly",
            nextDueDate: "2026-11-12",
            amountCents: 1000,
          }),
        ],
      }),
    );
    expect(p.comingItems.map((i) => i.date)).toEqual([
      "2026-11-12",
      "2026-11-19",
      "2026-11-26",
    ]);
    expect(p.comingSubscriptionsCents).toBe(3000);
  });

  it("does not count a subscription that renews next month, or a cancelled one", () => {
    const p = buildMonthPlan(
      base({
        subscriptions: [
          sub({ nextDueDate: "2026-12-01" }),
          sub({ id: "s2", status: "cancelled" }),
        ],
        bills: [bill({ status: "cancelled", expectedAmountCents: 5000 })],
      }),
    );
    expect(p.comingCents).toBe(0);
  });

  it("does not count a past-month catch-up of a subscription as this month spending", () => {
    const p = buildMonthPlan(
      base({ subscriptions: [sub({ nextDueDate: "2026-10-25" })] }),
    );
    // Oct 25 will be caught up by auto-pay but belongs to October. Nov 25 is this month.
    expect(p.comingItems.map((i) => i.date)).toEqual(["2026-11-25"]);
  });

  it("lists bills without an estimate instead of silently counting 0", () => {
    const p = buildMonthPlan(
      base({
        bills: [
          bill({}),
          bill({ id: "b2", name: "Phone", expectedAmountCents: 3000 }),
        ],
      }),
    );
    expect(p.billsWithoutEstimate).toBe(1);
    expect(p.comingBillsCents).toBe(3000);
  });

  it("converts foreign currency estimates to RON", () => {
    const p = buildMonthPlan(
      base({
        subscriptions: [sub({ amountCents: 1000, currency: "EUR" })],
        toRon: (c, cur) => (cur === "EUR" ? Math.round(c * 5) : c),
      }),
    );
    expect(p.comingSubscriptionsCents).toBe(5000);
  });

  it("works out the daily and weekly allowance from what is free", () => {
    // 21 days left on Nov 10 (10..30), 3000 - 1050 = 1950 free -> 92.85 per day
    const p = buildMonthPlan(
      base({ budgetCents: 300000, expenses: [exp({ amountCents: 105000 })] }),
    );
    expect(p.daysLeft).toBe(21);
    expect(p.freeCents).toBe(195000);
    expect(p.dailyCents).toBe(9285);
    expect(p.weeklyCents).toBe(9285 * 7);
  });

  it("last day of the month: all that is left is for today", () => {
    const p = buildMonthPlan(base({ today: "2026-11-30", budgetCents: 10000 }));
    expect(p.daysLeft).toBe(1);
    expect(p.dailyCents).toBe(10000);
    expect(p.weeklyCents).toBe(10000);
  });

  it("goes negative and red when the plan exceeds the budget, with a zero allowance", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: 100000,
        bills: [bill({ expectedAmountCents: 120000 })],
      }),
    );
    expect(p.freeCents).toBe(-20000);
    expect(p.level).toBe("over");
    expect(p.dailyCents).toBe(0);
  });

  it("levels follow the 80% and 100% rule on paid + coming", () => {
    expect(
      buildMonthPlan(
        base({ budgetCents: 100000, expenses: [exp({ amountCents: 79999 })] }),
      ).level,
    ).toBe("ok");
    expect(
      buildMonthPlan(
        base({
          budgetCents: 100000,
          expenses: [exp({ amountCents: 50000 })],
          bills: [bill({ expectedAmountCents: 30000 })],
        }),
      ).level,
    ).toBe("warning");
  });

  it("without a budget it still reports the month and has no free amount", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: null,
        expenses: [exp({})],
        subscriptions: [sub({})],
      }),
    );
    expect(p.freeCents).toBeNull();
    expect(p.level).toBeNull();
    expect(p.baseKind).toBeNull();
    expect(p.expectedCents).toBe(6000);
  });

  it("reports how much of the month has passed", () => {
    expect(
      buildMonthPlan(base({ today: "2026-11-15" })).monthElapsedPercent,
    ).toBe(50);
  });
});

describe("fixedCostShare", () => {
  it("is the share of the budget taken by bills and subscriptions, paid and coming", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: 100000,
        expenses: [
          exp({ source: "bill", amountCents: 20000 }),
          exp({ amountCents: 50000 }),
        ],
        subscriptions: [sub({ amountCents: 10000 })],
      }),
    );
    expect(fixedCostShare(p)).toBe(30);
  });
  it("is null without a budget", () =>
    expect(
      fixedCostShare(buildMonthPlan(base({ budgetCents: null }))),
    ).toBeNull());
});

describe("buildMonthPlan for other months", () => {
  it("a past month is a review: what was spent, the income, nothing still to pay, no allowance", () => {
    const p = buildMonthPlan(
      base({
        today: "2026-11-10",
        month: "2026-10",
        expenses: [
          exp({ date: "2026-10-05", amountCents: 20000 }),
          exp({ date: "2026-10-20", source: "imported", amountCents: 5000 }),
          exp({ amountCents: 999 }),
        ],
        income: [
          { date: "2026-10-10", amountCents: 450000 },
          { date: "2026-11-10", amountCents: 1 },
        ],
        bills: [
          bill({ nextDueDate: "2026-10-05", expectedAmountCents: 40000 }),
        ],
        subscriptions: [sub({ nextDueDate: "2026-10-25" })],
      }),
    );
    expect(p.period).toBe("past");
    expect(p.spentCents).toBe(25000);
    expect(p.incomeCents).toBe(450000);
    expect(p.comingCents).toBe(0);
    expect(p.baseKind).toBe("income"); // a finished month uses what really came in, not the estimate
    expect(p.freeCents).toBe(450000 - 25000);
    expect(p.dailyCents).toBe(0);
    expect(p.daysLeft).toBe(0);
    expect(p.monthElapsedPercent).toBe(100);
  });
  it("imported expenses count as spending", () => {
    const p = buildMonthPlan(
      base({
        expenses: [
          exp({ source: "imported", amountCents: 884 }),
          exp({ source: "imported", amountCents: 2100 }),
        ],
      }),
    );
    expect(p.spentCents).toBe(2984);
    expect(p.spentBySource.imported).toBe(2984);
  });
  it("a future month shows what is scheduled, without overdue bills from today", () => {
    const p = buildMonthPlan(
      base({
        today: "2026-11-10",
        month: "2026-12",
        bills: [
          bill({ nextDueDate: "2026-11-01", expectedAmountCents: 100000 }),
        ],
        subscriptions: [sub({ nextDueDate: "2026-11-25", amountCents: 4000 })],
      }),
    );
    expect(p.period).toBe("future");
    expect(p.comingItems.map((i) => [i.kind, i.date])).toEqual([
      ["bill", "2026-12-01"],
      ["subscription", "2026-12-25"],
    ]);
    expect(p.daysLeft).toBe(31);
    expect(p.monthElapsedPercent).toBe(0);
  });
  it("netCents is income minus what was paid", () => {
    const p = buildMonthPlan(
      base({
        expenses: [exp({ amountCents: 30000 })],
        income: [{ date: "2026-11-02", amountCents: 100000 }],
      }),
    );
    expect(netCents(p)).toBe(70000);
  });
});

describe("money in is what counts, the budget is only an estimate", () => {
  it("2,000 in and 2,000 out leaves 0, not minus the budget (the reported bug)", () => {
    const p = buildMonthPlan(
      base({
        today: "2026-11-10",
        month: "2026-10",
        budgetCents: 100000,
        income: [{ date: "2026-10-03", amountCents: 200000 }],
        expenses: [exp({ date: "2026-10-04", amountCents: 200000 })],
      }),
    );
    expect(p.freeCents).toBe(0);
    expect(p.baseCents).toBe(200000);
  });

  it("before the salary arrives, the estimate stands in for it", () => {
    const p = buildMonthPlan(
      base({ budgetCents: 300000, expenses: [exp({ amountCents: 50000 })] }),
    );
    expect(p).toMatchObject({
      baseKind: "estimate",
      baseCents: 300000,
      stillExpectedCents: 300000,
      freeCents: 250000,
    });
  });

  it("when part has arrived, the rest of the estimate is still expected", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: 300000,
        income: [{ date: "2026-11-02", amountCents: 3000 }],
      }),
    );
    expect(p).toMatchObject({
      baseKind: "partial",
      baseCents: 300000,
      stillExpectedCents: 297000,
      freeCents: 300000,
    });
  });

  it("once the real income reaches the estimate, the real amount is used", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: 300000,
        income: [{ date: "2026-11-02", amountCents: 450000 }],
        expenses: [exp({ amountCents: 100000 })],
      }),
    );
    expect(p).toMatchObject({
      baseKind: "income",
      baseCents: 450000,
      stillExpectedCents: 0,
      freeCents: 350000,
    });
  });

  it("without an estimate, the real income is used", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: null,
        income: [{ date: "2026-11-02", amountCents: 120000 }],
        subscriptions: [sub({ amountCents: 20000 })],
      }),
    );
    expect(p).toMatchObject({
      baseKind: "income",
      baseCents: 120000,
      freeCents: 100000,
    });
  });

  it("a past month with no income recorded falls back to the estimate", () => {
    const p = buildMonthPlan(
      base({
        month: "2026-10",
        budgetCents: 100000,
        expenses: [exp({ date: "2026-10-04", amountCents: 30000 })],
      }),
    );
    expect(p).toMatchObject({ baseKind: "estimate", freeCents: 70000 });
  });

  it("spending more than came in is negative and red", () => {
    const p = buildMonthPlan(
      base({
        budgetCents: null,
        income: [{ date: "2026-11-02", amountCents: 100000 }],
        expenses: [exp({ amountCents: 130000 })],
      }),
    );
    expect(p.freeCents).toBe(-30000);
    expect(p.level).toBe("over");
  });
});
