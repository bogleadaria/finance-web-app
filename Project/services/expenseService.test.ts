import { describe, it, expect } from 'vitest'
import { validateExpense } from './expenseService'

const ok = { amountCents: 450, date: '2026-11-10', categoryId: 'food' }
describe('validateExpense', () => {
  it('accepts a valid expense', () => expect(validateExpense(ok)).toEqual([]))
  it('rejects zero, negative and fractional amounts', () => {
    for (const v of [0, -1, 2.5]) expect(validateExpense({ ...ok, amountCents: v })).toContain('Amount must be greater than 0.')
  })
  it('rejects missing date and category', () => {
    expect(validateExpense({ ...ok, date: '' })).toContain('Date is required.')
    expect(validateExpense({ ...ok, categoryId: '' })).toContain('Choose a category.')
  })
})
