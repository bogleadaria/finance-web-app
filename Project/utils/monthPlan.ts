import type { Bill, Cycle, Expense, Subscription } from '../app/types'
import { getNextDueDate } from './recurrence'
import { budgetProgress, type BudgetLevel } from './budget'
import { monthOf, spendingBySource, type ToRon } from './dashboard'

export interface ComingItem {
  kind: 'bill' | 'subscription'
  id: string
  name: string
  date: string
  /** Estimate in RON. Bills without an estimate have 0 and are listed in `billsWithoutEstimate`. */
  cents: number
  overdue: boolean
}

export interface MonthPlan {
  month: string
  daysLeft: number // including today
  /** Already paid this month, in RON. Includes bills and subscriptions that were paid. */
  spentCents: number
  spentBySource: Record<Expense['source'], number>
  /** Still to pay before the month ends (estimates in RON). */
  comingBillsCents: number
  comingSubscriptionsCents: number
  comingCents: number
  comingItems: ComingItem[]
  billsWithoutEstimate: number
  /** Everything this month: paid + still to pay. */
  expectedCents: number
  budgetCents: number | null
  /** Budget - spent - coming. Negative when the plan is over budget. null without a budget. */
  freeCents: number | null
  level: BudgetLevel | null
  /** What can be spent per day / per week (up to 7 days) and still stay in budget. 0 when nothing is left. */
  dailyCents: number
  weeklyCents: number
  /** Share of the month that has passed, 0-100. */
  monthElapsedPercent: number
}

/** Every due date of a recurring item inside `month`. With `includeOverdue`, earlier unpaid dates count too. */
function occurrences(start: string, cycle: Cycle, month: string, includeOverdue: boolean): string[] {
  const out: string[] = []
  let d = start
  for (let i = 0; i < 120 && monthOf(d) <= month; i++) {
    const m = monthOf(d)
    if (m === month || (includeOverdue && m < month)) out.push(d)
    d = getNextDueDate(d, cycle)
  }
  return out
}

const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export interface PlanInput {
  today: string // "YYYY-MM-DD"
  budgetCents: number | null
  expenses: Expense[]
  bills: (Bill & { id: string })[]
  subscriptions: (Subscription & { id: string })[]
  toRon: ToRon
}

/**
 * Answers "how much can I still spend this month?" in one place.
 * - Paid bills and subscriptions are already expenses, so they are in `spentCents` and never counted twice:
 *   paying moves the due date to the next cycle.
 * - Bills: every unpaid due date up to the end of the month counts, overdue ones included (they will be paid now).
 * - Subscriptions: every charge dated in this month that has not happened yet (a weekly one can happen several times).
 */
export function buildMonthPlan({ today, budgetCents, expenses, bills, subscriptions, toRon }: PlanInput): MonthPlan {
  const month = monthOf(today)
  const total = daysInMonth(month)
  const day = Number(today.slice(8, 10))
  const daysLeft = total - day + 1

  const spentBySource = spendingBySource(expenses, month)
  const spentCents = spentBySource.manual + spentBySource.bill + spentBySource.subscription

  const items: ComingItem[] = []
  let billsWithoutEstimate = 0
  for (const b of bills.filter((x) => x.status === 'active')) {
    const dates = occurrences(b.nextDueDate, b.cycle, month, true)
    if (b.expectedAmountCents === undefined && dates.length) billsWithoutEstimate++
    for (const date of dates) {
      items.push({
        kind: 'bill', id: b.id, name: b.name, date, overdue: date < today,
        cents: b.expectedAmountCents === undefined ? 0 : toRon(b.expectedAmountCents, b.currency),
      })
    }
  }
  for (const s of subscriptions.filter((x) => x.status === 'active')) {
    for (const date of occurrences(s.nextDueDate, s.cycle, month, false)) {
      items.push({ kind: 'subscription', id: s.id, name: s.name, date, overdue: false, cents: toRon(s.amountCents, s.currency) })
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))

  const comingBillsCents = items.filter((i) => i.kind === 'bill').reduce((s, i) => s + i.cents, 0)
  const comingSubscriptionsCents = items.filter((i) => i.kind === 'subscription').reduce((s, i) => s + i.cents, 0)
  const comingCents = comingBillsCents + comingSubscriptionsCents
  const expectedCents = spentCents + comingCents

  const hasBudget = budgetCents !== null && budgetCents > 0
  const freeCents = hasBudget ? budgetCents! - expectedCents : null
  const spendable = Math.max(0, freeCents ?? 0)
  const dailyCents = Math.floor(spendable / daysLeft)

  return {
    month, daysLeft, spentCents, spentBySource,
    comingBillsCents, comingSubscriptionsCents, comingCents, comingItems: items, billsWithoutEstimate,
    expectedCents,
    budgetCents: hasBudget ? budgetCents : null,
    freeCents,
    level: hasBudget ? budgetProgress(expectedCents, budgetCents!).level : null,
    dailyCents,
    weeklyCents: dailyCents * Math.min(7, daysLeft),
    monthElapsedPercent: Math.round((day / total) * 100),
  }
}

/** Share of the budget taken by bills and subscriptions (paid + coming), for the insight line. */
export function fixedCostShare(plan: MonthPlan): number | null {
  if (!plan.budgetCents) return null
  const fixed = plan.spentBySource.bill + plan.spentBySource.subscription + plan.comingCents
  return Math.round((fixed / plan.budgetCents) * 100)
}
