import { describe, it, expect } from 'vitest'
import { findTrackedSubscription, toSubscriptionInput } from './detectedService'
import type { DetectedSubscription } from '../app/types'

const d = (o: Partial<DetectedSubscription> = {}): DetectedSubscription => ({
  name: 'Netflix', merchant: 'netflix_RON', lastChargeDate: '2026-11-05', occurrences: 4, amountCents: 4999, cycle: 'monthly',
  nextDueDate: '2026-12-05', categoryId: 'entertainment', catalogId: 'netflix', confidence: 'high', score: 0.9, transactionIds: ['a'],
  status: 'pending', createdAt: '', ...o,
})

describe('toSubscriptionInput', () => {
  it('keeps a future date and carries currency and category', () => {
    expect(toSubscriptionInput(d({ currency: 'EUR' }), '2026-11-20')).toEqual({
      name: 'Netflix', amountCents: 4999, currency: 'EUR', cycle: 'monthly', nextDueDate: '2026-12-05', categoryId: 'entertainment',
    })
  })
  it('rolls a date that has passed since the detection forward, never to the past', () => {
    expect(toSubscriptionInput(d({ nextDueDate: '2026-12-05' }), '2027-02-20').nextDueDate).toBe('2027-03-05')
    expect(toSubscriptionInput(d({ nextDueDate: '2026-12-05' }), '2026-12-05').nextDueDate).toBe('2026-12-05')
  })
})

describe('findTrackedSubscription', () => {
  const subs = [
    { id: '1', name: 'Netflix Premium', status: 'active' },
    { id: '2', name: 'Spotify', status: 'cancelled' },
    { id: '3', name: 'Gym', status: 'active' },
  ]
  it('finds the same service by name', () => expect(findTrackedSubscription(d(), subs)?.id).toBe('1'))
  it('ignores cancelled subscriptions', () => expect(findTrackedSubscription(d({ name: 'Spotify', catalogId: 'spotify' }), subs)).toBeUndefined())
  it('returns nothing for a new service', () => expect(findTrackedSubscription(d({ name: 'Disney+', catalogId: 'disney-plus' }), subs)).toBeUndefined())
})
