import type { Bill, Cycle, Expense, Subscription } from "../app/types";
import { getNextDueDate } from "./recurrence";
import { budgetProgress, type BudgetLevel } from "./budget";
import { monthOf, spendingBySource, type ToRon } from "./dashboard";

export interface ComingItem {
  kind: "bill" | "subscription";
  id: string;
  name: string;
  date: string;
  /** Estimate in RON. Bills without an estimate have 0 and are listed in `billsWithoutEstimate`. */
  cents: number;
  overdue: boolean;
}

export interface MonthPlan {
  month: string;
  /** 'current' plans ahead; 'past' is a review of a finished month; 'future' is only what is scheduled. */
  period: "past" | "current" | "future";
  /** Income this month (RON). */
  incomeCents: number;
  daysLeft: number; // including today
  /** Already paid this month, in RON. Includes bills and subscriptions that were paid. */
  spentCents: number;
  spentBySource: Record<Expense["source"], number>;
  /** Still to pay before the month ends (estimates in RON). */
  comingBillsCents: number;
  comingSubscriptionsCents: number;
  comingCents: number;
  comingItems: ComingItem[];
  billsWithoutEstimate: number;
  /** Everything this month: paid + still to pay. */
  expectedCents: number;
  /** The expected monthly income the user set (the estimate), or null. */
  estimateCents: number | null;
  /**
   * The money to work with this month:
   * - 'income': what really came in (it reached the estimate, or there is no estimate, or the month is over)
   * - 'estimate': nothing came in yet, so the expected income is used
   * - 'partial': some money came in; the rest of the estimate is still expected
   * null when there is neither income nor an estimate.
   */
  baseCents: number | null;
  baseKind: "income" | "estimate" | "partial" | null;
  /** Part of the base that has not arrived yet (estimate - income), 0 when it all arrived. */
  stillExpectedCents: number;
  /** Money in - money out - still to pay. Negative when more goes out than comes in. null without a base. */
  freeCents: number | null;
  level: BudgetLevel | null;
  /** What can be spent per day / per week (up to 7 days) and still stay in budget. 0 when nothing is left. */
  dailyCents: number;
  weeklyCents: number;
  /** Share of the month that has passed, 0-100. */
  monthElapsedPercent: number;
}

/** Every due date of a recurring item inside `month`. With `includeOverdue`, earlier unpaid dates count too. */
function occurrences(
  start: string,
  cycle: Cycle,
  month: string,
  includeOverdue: boolean,
): string[] {
  const out: string[] = [];
  let d = start;
  for (let i = 0; i < 120 && monthOf(d) <= month; i++) {
    const m = monthOf(d);
    if (m === month || (includeOverdue && m < month)) out.push(d);
    d = getNextDueDate(d, cycle);
  }
  return out;
}

const daysInMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export interface PlanInput {
  today: string; // "YYYY-MM-DD"
  /** The month to show, "YYYY-MM". Defaults to the month of `today`. */
  month?: string;
  income?: { date: string; amountCents: number }[];
  /** Expected monthly income (an estimate until the real income arrives). */
  budgetCents: number | null;
  expenses: Expense[];
  bills: (Bill & { id: string })[];
  subscriptions: (Subscription & { id: string })[];
  toRon: ToRon;
}

/**
 * Answers "how much can I still spend this month?" in one place.
 * - Paid bills and subscriptions are already expenses, so they are in `spentCents` and never counted twice:
 *   paying moves the due date to the next cycle.
 * - Bills: every unpaid due date up to the end of the month counts, overdue ones included (they will be paid now).
 * - Subscriptions: every charge dated in this month that has not happened yet (a weekly one can happen several times).
 */
export function buildMonthPlan({
  today,
  month: wanted,
  income = [],
  budgetCents,
  expenses,
  bills,
  subscriptions,
  toRon,
}: PlanInput): MonthPlan {
  const current = monthOf(today);
  const month = wanted ?? current;
  const period =
    month < current ? "past" : month > current ? "future" : "current";
  const total = daysInMonth(month);
  // For a past month every day has passed; for a future month none has
  const day =
    period === "current"
      ? Number(today.slice(8, 10))
      : period === "past"
        ? total
        : 0;
  const daysLeft =
    period === "current" ? total - day + 1 : period === "future" ? total : 0;

  const spentBySource = spendingBySource(expenses, month);
  const spentCents =
    spentBySource.manual +
    spentBySource.bill +
    spentBySource.subscription +
    spentBySource.imported;
  const incomeCents = income
    .filter((i) => monthOf(i.date) === month)
    .reduce((s, i) => s + i.amountCents, 0);

  const items: ComingItem[] = [];
  let billsWithoutEstimate = 0;
  // A finished month has nothing left to pay: what happened is in the expenses
  const activeBills =
    period === "past" ? [] : bills.filter((x) => x.status === "active");
  const activeSubs =
    period === "past" ? [] : subscriptions.filter((x) => x.status === "active");
  for (const b of activeBills) {
    // overdue bills from earlier months belong to the current month (they will be paid now), not to a future one
    const dates = occurrences(
      b.nextDueDate,
      b.cycle,
      month,
      period === "current",
    );
    if (b.expectedAmountCents === undefined && dates.length)
      billsWithoutEstimate++;
    for (const date of dates) {
      items.push({
        kind: "bill",
        id: b.id,
        name: b.name,
        date,
        overdue: date < today,
        cents:
          b.expectedAmountCents === undefined
            ? 0
            : toRon(b.expectedAmountCents, b.currency),
      });
    }
  }
  for (const s of activeSubs) {
    for (const date of occurrences(s.nextDueDate, s.cycle, month, false)) {
      items.push({
        kind: "subscription",
        id: s.id,
        name: s.name,
        date,
        overdue: false,
        cents: toRon(s.amountCents, s.currency),
      });
    }
  }
  items.sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
  );

  const comingBillsCents = items
    .filter((i) => i.kind === "bill")
    .reduce((s, i) => s + i.cents, 0);
  const comingSubscriptionsCents = items
    .filter((i) => i.kind === "subscription")
    .reduce((s, i) => s + i.cents, 0);
  const comingCents = comingBillsCents + comingSubscriptionsCents;
  const expectedCents = spentCents + comingCents;

  // Money in is what really counts. The estimate only stands in for income that has not arrived yet,
  // so it never lowers what really came in, and a finished month uses the real income only.
  const estimate = budgetCents !== null && budgetCents > 0 ? budgetCents : null;
  let baseCents: number | null;
  let baseKind: MonthPlan["baseKind"];
  if (period === "past") {
    baseCents = incomeCents > 0 ? incomeCents : estimate;
    baseKind = incomeCents > 0 ? "income" : estimate ? "estimate" : null;
  } else if (estimate === null) {
    baseCents = incomeCents > 0 ? incomeCents : null;
    baseKind = incomeCents > 0 ? "income" : null;
  } else {
    baseCents = Math.max(incomeCents, estimate);
    baseKind =
      incomeCents >= estimate
        ? "income"
        : incomeCents > 0
          ? "partial"
          : "estimate";
  }
  const stillExpectedCents =
    baseCents === null ? 0 : Math.max(0, baseCents - incomeCents);
  const freeCents = baseCents === null ? null : baseCents - expectedCents;
  const spendable = Math.max(0, freeCents ?? 0);
  const dailyCents = daysLeft > 0 ? Math.floor(spendable / daysLeft) : 0;

  return {
    month,
    period,
    incomeCents,
    daysLeft,
    spentCents,
    spentBySource,
    comingBillsCents,
    comingSubscriptionsCents,
    comingCents,
    comingItems: items,
    billsWithoutEstimate,
    expectedCents,
    estimateCents: estimate,
    baseCents,
    baseKind,
    stillExpectedCents,
    freeCents,
    level: baseCents
      ? budgetProgress(expectedCents, baseCents).level
      : baseCents === 0 && expectedCents > 0
        ? "over"
        : null,
    dailyCents,
    weeklyCents: dailyCents * Math.min(7, daysLeft),
    monthElapsedPercent: Math.round((day / total) * 100),
  };
}

/** Share of the month's money taken by bills and subscriptions (paid + coming), for the insight line. */
export function fixedCostShare(plan: MonthPlan): number | null {
  if (!plan.baseCents) return null;
  const fixed =
    plan.spentBySource.bill +
    plan.spentBySource.subscription +
    plan.comingCents;
  return Math.round((fixed / plan.baseCents) * 100);
}

/** Money that came in minus everything that went out (paid) in the month. */
export const netCents = (plan: MonthPlan): number =>
  plan.incomeCents - plan.spentCents;
