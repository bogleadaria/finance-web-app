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
})
