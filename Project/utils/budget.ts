export type BudgetLevel = 'ok' | 'warning' | 'over'

export interface BudgetProgress {
  spentCents: number
  limitCents: number
  remainingCents: number // negative when over the limit
  percent: number // 0-100+, one decimal, for display only
  level: BudgetLevel
}

/**
 * Green below 80%, yellow from 80%, red at 100% or more.
 * The level is decided with integers (no float comparison), so exactly 80% or 100% is never missed.
 */
export function budgetProgress(spentCents: number, limitCents: number): BudgetProgress {
  const level: BudgetLevel = spentCents * 100 >= limitCents * 100 ? 'over' : spentCents * 100 >= limitCents * 80 ? 'warning' : 'ok'
  return {
    spentCents, limitCents,
    remainingCents: limitCents - spentCents,
    percent: limitCents > 0 ? Math.round((spentCents / limitCents) * 1000) / 10 : 0,
    level,
  }
}

export function validateBudgetAmount(cents: number): string[] {
  return Number.isInteger(cents) && cents > 0 ? [] : ['The budget must be greater than 0.']
}
