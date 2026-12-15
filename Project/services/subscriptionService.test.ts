import { describe, it, expect } from 'vitest'
import { validateSubscription, type SubscriptionInput } from './subscriptionService'

const ok: SubscriptionInput = {
  name: 'Netflix', amountCents: 1599, cycle: 'monthly', nextDueDate: '2026-11-10', categoryId: 'entertainment',
}
const today = '2026-11-10'

describe('validateSubscription', () => {
  it('accepts a valid subscription, due today included', () => {
    expect(validateSubscription(ok, today)).toEqual([])
  })
  it('rejects a due date in the past', () => {
    expect(validateSubscription({ ...ok, nextDueDate: '2026-11-09' }, today)).toContain('Next due date must be today or later.')
  })
  it('rejects empty name, zero or fractional amount, bad cycle', () => {
    expect(validateSubscription({ ...ok, name: '  ' }, today)).toContain('Name is required.')
    expect(validateSubscription({ ...ok, amountCents: 0 }, today)).toContain('Amount must be greater than 0.')
    expect(validateSubscription({ ...ok, amountCents: 10.5 }, today)).toContain('Amount must be greater than 0.')
    expect(validateSubscription({ ...ok, cycle: 'daily' as never }, today)).toContain('Choose weekly, monthly or yearly.')
  })
})
