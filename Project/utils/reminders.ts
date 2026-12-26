import type { Bill } from "../app/types/bill";
import type { Subscription } from "../app/types/subscription";

export interface ReminderItem {
  type: "bill" | "subscription";
  refId: string;
  name: string;
  dueDate: string;
  /** Bills: the estimate, if any. Subscriptions: the fixed amount. In `currency`. */
  amountCents?: number;
  currency: string;
  overdue: boolean;
}

export const MAX_REMINDER_DAYS = 30;
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5)
    .toISOString()
    .slice(0, 10);

/** The last due date that is "soon" for a user who wants to be told `daysBefore` days ahead. */
export function reminderHorizon(
  today: string,
  daysBefore: number | undefined,
): string {
  const d = Math.min(
    MAX_REMINDER_DAYS,
    Math.max(0, Math.floor(daysBefore ?? 3)),
  );
  return addDays(today, d);
}

/**
 * What a user should be reminded about today:
 * - active bills due within the horizon, and overdue bills (the user still has to pay them);
 * - active subscriptions charged within the horizon (never in the past: those are paid automatically).
 * Sorted by due date.
 */
export function dueReminders(
  bills: (Bill & { id: string })[],
  subscriptions: (Subscription & { id: string })[],
  today: string,
  daysBefore: number | undefined,
): ReminderItem[] {
  const until = reminderHorizon(today, daysBefore);
  const out: ReminderItem[] = [];
  for (const b of bills) {
    if (b.status !== "active" || b.nextDueDate > until) continue;
    out.push({
      type: "bill",
      refId: b.id,
      name: b.name,
      dueDate: b.nextDueDate,
      amountCents: b.expectedAmountCents,
      currency: b.currency ?? "RON",
      overdue: b.nextDueDate < today,
    });
  }
  for (const s of subscriptions) {
    if (s.status !== "active" || s.nextDueDate < today || s.nextDueDate > until)
      continue;
    out.push({
      type: "subscription",
      refId: s.id,
      name: s.name,
      dueDate: s.nextDueDate,
      amountCents: s.amountCents,
      currency: s.currency ?? "RON",
      overdue: false,
    });
  }
  return out.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name),
  );
}

/** One reminder per item and due date, ever. Used as the notifications document id. */
export const notificationId = (
  i: Pick<ReminderItem, "type" | "refId" | "dueDate">,
) => `${i.type}_${i.refId}_${i.dueDate}`;
