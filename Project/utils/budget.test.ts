import { describe, it, expect } from 'vitest'
import { budgetProgress, validateBudgetAmount } from './budget'

describe('budgetProgress', () => {
  it('is green below 80%', () => expect(budgetProgress(7999, 10000).level).toBe('ok'))
  it('turns yellow at exactly 80%', () => expect(budgetProgress(8000, 10000).level).toBe('warning'))
  it('stays yellow just below 100%', () => expect(budgetProgress(9999, 10000).level).toBe('warning'))
  it('turns red at exactly 100% and above', () => {
    expect(budgetProgress(10000, 10000).level).toBe('over')
    expect(budgetProgress(15000, 10000).level).toBe('over')
  })
  it('reports exact remaining cents, negative when over', () => {
    expect(budgetProgress(2550, 10000).remainingCents).toBe(7450)
    expect(budgetProgress(12000, 10000).remainingCents).toBe(-2000)
  })
  it('percent is for display and can exceed 100', () => {
    expect(budgetProgress(2500, 10000).percent).toBe(25)
    expect(budgetProgress(15000, 10000).percent).toBe(150)
  })
  it('handles nothing spent', () => expect(budgetProgress(0, 10000)).toMatchObject({ level: 'ok', percent: 0, remainingCents: 10000 }))
})

describe('validateBudgetAmount', () => {
  it('accepts positive whole cents only', () => {
    expect(validateBudgetAmount(100)).toEqual([])
    for (const v of [0, -5, 1.5]) expect(validateBudgetAmount(v)).toHaveLength(1)
  })
})
