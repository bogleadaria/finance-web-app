import type { Bill, Expense, Subscription } from '../app/types'
import { normalizeToMonthly } from './recurrence'

/** "2026-11-10" -> "2026-11" */
export const monthOf = (date: string) => date.slice(0, 7)

const inMonth = (e: Expense, month: string) => monthOf(e.date) === month

export function spendingInMonth(expenses: Expense[], month: string): number {
  return expenses.filter((e) => inMonth(e, month)).reduce((s, e) => s + e.amountCents, 0)
}

/** Totals per category for one month, biggest first. */
export function spendingByCategory(expenses: Expense[], month: string): { categoryId: string; cents: number }[] {
  const totals = new Map<string, number>()
  for (const e of expenses) if (inMonth(e, month)) totals.set(e.categoryId, (totals.get(e.categoryId) ?? 0) + e.amountCents)
  return [...totals].map(([categoryId, cents]) => ({ categoryId, cents })).sort((a, b) => b.cents - a.cents)
}

/** Month keys ending at `month`, oldest first. */
export function lastMonths(month: string, count: number): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return Array.from({ length: count }, (_, i) => {
    const t = y * 12 + (m - 1) - (count - 1 - i)
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
  })
}

export function monthlyTrend(expenses: Expense[], month: string, count = 6): { month: string; cents: number }[] {
  return lastMonths(month, count).map((m) => ({ month: m, cents: spendingInMonth(expenses, m) }))
}

export function activeSubscriptionCost(subs: Subscription[]): { monthlyCents: number; yearlyCents: number; count: number } {
  const active = subs.filter((s) => s.status === 'active')
  const monthlyCents = active.reduce((sum, s) => sum + normalizeToMonthly(s), 0)
  return { monthlyCents, yearlyCents: monthlyCents * 12, count: active.length }
}

/**
 * Bills paid so far this month (real amounts from bill expenses) and bills still due:
 * active bills due this month or overdue, valued at their estimate when they have one.
 */
export function billsSummary(bills: Bill[], expenses: Expense[], month: string) {
  const paidCents = expenses.filter((e) => e.source === 'bill' && inMonth(e, month)).reduce((s, e) => s + e.amountCents, 0)
  const paidCount = expenses.filter((e) => e.source === 'bill' && inMonth(e, month)).length
  const due = bills.filter((b) => b.status === 'active' && monthOf(b.nextDueDate) <= month)
  return {
    paidCents, paidCount,
    dueCents: due.reduce((s, b) => s + (b.expectedAmountCents ?? 0), 0),
    dueCount: due.length,
    dueWithoutEstimate: due.filter((b) => b.expectedAmountCents === undefined).length,
  }
}

/** Active items sorted by due date. Bills carry an `overdue` flag, subscriptions never do. */
export function upcomingBills<T extends Bill>(bills: T[], today: string): (T & { overdue: boolean })[] {
  return bills
    .filter((b) => b.status === 'active')
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .map((b) => ({ ...b, overdue: b.nextDueDate < today }))
}

export function upcomingSubscriptions<T extends Subscription>(subs: T[]): T[] {
  return subs.filter((s) => s.status === 'active').sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
}

/** Whole days from `today` to `date` (negative when in the past). */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 864e5)
}
