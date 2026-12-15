import { describe, it, expect } from 'vitest'
import { validateBill, type BillInput } from './billService'

const ok: BillInput = { name: 'Rent', cycle: 'monthly', nextDueDate: '2020-01-01', categoryId: 'housing' }

describe('validateBill', () => {
  it('accepts a bill with no estimate and a past due date (overdue)', () => {
    expect(validateBill(ok)).toEqual([])
  })
  it('accepts a valid estimate', () => {
    expect(validateBill({ ...ok, expectedAmountCents: 45000 })).toEqual([])
  })
  it('rejects a zero, negative or fractional estimate', () => {
    for (const v of [0, -5, 10.5]) {
      expect(validateBill({ ...ok, expectedAmountCents: v })).toContain('Estimated amount must be greater than 0, or left empty.')
    }
  })
  it('rejects missing name and bad cycle', () => {
    expect(validateBill({ ...ok, name: '' })).toContain('Name is required.')
    expect(validateBill({ ...ok, cycle: 'daily' as never })).toContain('Choose weekly, monthly or yearly.')
  })
})
