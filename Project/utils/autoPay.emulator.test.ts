import { describe, it, expect, beforeEach } from 'vitest'
import { initializeApp, getApps } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { processDueSubscriptions } from './autoPay'

const app = getApps()[0] ?? initializeApp({ projectId: 'demo-app' })
const db = getFirestore(app)
const NOW = new Date('2026-11-10T08:00:00Z')

async function addSub(uid: string, id: string, data: object) {
  await db.doc(`users/${uid}/subscriptions/${id}`).set({
    name: 'Netflix', amountCents: 1599, cycle: 'monthly', nextDueDate: '2026-11-10',
    categoryId: 'entertainment', status: 'active', source: 'manual', createdAt: NOW.toISOString(), ...data,
  })
}

describe('processDueSubscriptions (emulator)', () => {
  let uid: string
  beforeEach(() => { uid = `u${Math.random().toString(36).slice(2)}` })

  it('pays a subscription due today and advances the date', async () => {
    await addSub(uid, 's1', {})
    const r = await processDueSubscriptions(db, NOW)
    expect(r.paymentsCreated).toBe(1)
    const sub = (await db.doc(`users/${uid}/subscriptions/s1`).get()).data()!
    expect(sub.nextDueDate).toBe('2026-12-10')
    expect(sub.lastAutoPaidAt).toBe(NOW.toISOString())
    const pay = await db.doc(`users/${uid}/subscriptions/s1/payments/2026-11-10`).get()
    expect(pay.data()).toMatchObject({ amountCents: 1599, auto: true })
    const exp = (await db.collection(`users/${uid}/expenses`).get()).docs.map((d) => d.data())
    expect(exp).toHaveLength(1)
    expect(exp[0]).toMatchObject({ source: 'subscription', subscriptionId: 's1', date: '2026-11-10', amountCents: 1599 })
  })

  it('is idempotent: a second run creates nothing', async () => {
    await addSub(uid, 's1', {})
    await processDueSubscriptions(db, NOW)
    const again = await processDueSubscriptions(db, NOW)
    expect(again.paymentsCreated).toBe(0)
    expect((await db.collection(`users/${uid}/expenses`).get()).size).toBe(1)
  })

  it('catches up every missed due date', async () => {
    await addSub(uid, 's1', { nextDueDate: '2026-08-10' }) // Aug, Sep, Oct, Nov
    const r = await processDueSubscriptions(db, NOW)
    expect(r.paymentsCreated).toBe(4)
    expect((await db.collection(`users/${uid}/subscriptions/s1/payments`).get()).size).toBe(4)
    expect((await db.doc(`users/${uid}/subscriptions/s1`).get()).data()!.nextDueDate).toBe('2026-12-10')
  })

  it('skips cancelled and not-yet-due subscriptions', async () => {
    await addSub(uid, 'cancelled', { status: 'cancelled' })
    await addSub(uid, 'future', { nextDueDate: '2026-11-11' })
    const r = await processDueSubscriptions(db, NOW)
    expect(r.paymentsCreated).toBe(0)
    expect((await db.collection(`users/${uid}/expenses`).get()).size).toBe(0)
  })

  it('does not double charge when two runs happen at once', async () => {
    await addSub(uid, 's1', {})
    await Promise.all([processDueSubscriptions(db, NOW), processDueSubscriptions(db, NOW)])
    expect((await db.collection(`users/${uid}/expenses`).get()).size).toBe(1)
    expect((await db.collection(`users/${uid}/subscriptions/s1/payments`).get()).size).toBe(1)
  })

  describe('foreign currency', () => {
    const rates: Record<string, number> = { '2026-08-10': 4.9, '2026-09-10': 4.95, '2026-10-10': 5.0, '2026-11-10': 5.1 }
    const getRate = async (currency: string, date: string) => {
      if (currency !== 'EUR') throw new Error('no rate')
      return { rate: rates[date]!, rateDate: date }
    }

    it('charges a EUR subscription in RON at the rate of the due date, keeping the original amount', async () => {
      await addSub(uid, 'eur', { currency: 'EUR', amountCents: 1599 })
      const r = await processDueSubscriptions(db, NOW, getRate)
      expect(r.paymentsCreated).toBe(1)
      const exp = (await db.collection(`users/${uid}/expenses`).get()).docs[0]!.data()
      expect(exp).toMatchObject({
        amountCents: 8155, currency: 'EUR', originalAmountCents: 1599, fxRate: 5.1, fxDate: '2026-11-10', source: 'subscription',
      }) // 15.99 EUR x 5.1 = 81.549 -> 81.55 RON
      const pay = (await db.doc(`users/${uid}/subscriptions/eur/payments/2026-11-10`).get()).data()
      expect(pay).toMatchObject({ amountCents: 8155, originalAmountCents: 1599, currency: 'EUR', fxRate: 5.1 })
      // the subscription itself keeps its own currency and amount
      expect((await db.doc(`users/${uid}/subscriptions/eur`).get()).data()).toMatchObject({ amountCents: 1599, currency: 'EUR' })
    })

    it('catch-up uses the rate of each missed due date, not today\'s', async () => {
      await addSub(uid, 'eur', { currency: 'EUR', amountCents: 1000, nextDueDate: '2026-08-10' })
      await processDueSubscriptions(db, NOW, getRate)
      const exp = (await db.collection(`users/${uid}/expenses`).orderBy('date').get()).docs.map((d) => [d.data().date, d.data().amountCents])
      expect(exp).toEqual([['2026-08-10', 4900], ['2026-09-10', 4950], ['2026-10-10', 5000], ['2026-11-10', 5100]])
    })

    it('skips (and later retries) a subscription whose rate is unavailable, without charging anything', async () => {
      await addSub(uid, 'usd', { currency: 'USD' })
      const r = await processDueSubscriptions(db, NOW, getRate)
      expect(r).toMatchObject({ paymentsCreated: 0, skippedNoRate: 1 })
      expect((await db.collection(`users/${uid}/expenses`).get()).size).toBe(0)
      expect((await db.doc(`users/${uid}/subscriptions/usd`).get()).data()!.nextDueDate).toBe('2026-11-10') // untouched
      const retry = await processDueSubscriptions(db, NOW, async () => ({ rate: 4.5, rateDate: '2026-11-10' }))
      expect(retry.paymentsCreated).toBe(1)
    })

    it('RON subscriptions still work without a rate provider', async () => {
      await addSub(uid, 'ron', { currency: 'RON', amountCents: 5000 })
      expect((await processDueSubscriptions(db, NOW)).paymentsCreated).toBe(1)
    })
  })
})
