import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection, doc, getDoc, setDoc } from 'firebase/firestore'
import { register } from './authService'
import { recordDueSubscriptions } from './autoPayClient'
import { createSubscription } from './subscriptionService'

const app = initializeApp({ apiKey: 'demo-key', projectId: process.env.GCLOUD_PROJECT ?? 'demo-app' }, 'autopayclient')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `a${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')
const NOW = new Date('2026-11-10T08:00:00Z')

// A subscription is created through the service (its due date must be in the future), then moved into the past
// the way time would have moved it, using the owner's own write access.
async function sub(uid: string, id: string, data: object = {}) {
  await setDoc(doc(db, 'users', uid, 'subscriptions', id), {
    name: 'Netflix', amountCents: 1599, cycle: 'monthly', nextDueDate: '2026-11-10', categoryId: 'entertainment', status: 'active', source: 'manual', createdAt: '', ...data,
  })
}
const expenses = async (uid: string) => (await getDocs(collection(db, 'users', uid, 'expenses'))).docs.map((d) => d.data())

describe('recordDueSubscriptions (app, emulator)', () => {
  it('records a due subscription from the app: payment, expense, next date', async () => {
    const u = await newUser()
    await sub(u.uid, 's1')
    const r = await recordDueSubscriptions(db, u.uid, undefined, NOW)
    expect(r).toEqual({ paymentsCreated: 1, skippedNoRate: 0 })
    expect((await getDoc(doc(db, 'users', u.uid, 'subscriptions', 's1'))).data()).toMatchObject({ nextDueDate: '2026-12-10', lastAutoPaidAt: NOW.toISOString() })
    expect((await getDoc(doc(db, 'users', u.uid, 'subscriptions', 's1', 'payments', '2026-11-10'))).data()).toMatchObject({ amountCents: 1599, auto: true })
    const e = await expenses(u.uid)
    expect(e).toHaveLength(1)
    expect(e[0]).toMatchObject({ source: 'subscription', subscriptionId: 's1', date: '2026-11-10', amountCents: 1599 })
  })

  it('is idempotent, also when two tabs run at the same time', async () => {
    const u = await newUser()
    await sub(u.uid, 's1')
    await Promise.all([recordDueSubscriptions(db, u.uid, undefined, NOW), recordDueSubscriptions(db, u.uid, undefined, NOW)])
    await recordDueSubscriptions(db, u.uid, undefined, NOW)
    expect(await expenses(u.uid)).toHaveLength(1)
    expect((await getDocs(collection(db, 'users', u.uid, 'subscriptions', 's1', 'payments'))).size).toBe(1)
  })

  it('catches up every missed due date and skips cancelled and future subscriptions', async () => {
    const u = await newUser()
    await sub(u.uid, 'old', { nextDueDate: '2026-08-10' })
    await sub(u.uid, 'cancelled', { status: 'cancelled' })
    await sub(u.uid, 'future', { nextDueDate: '2026-11-11' })
    const r = await recordDueSubscriptions(db, u.uid, undefined, NOW)
    expect(r.paymentsCreated).toBe(4)
    expect((await getDoc(doc(db, 'users', u.uid, 'subscriptions', 'old'))).data()!.nextDueDate).toBe('2026-12-10')
    expect(await expenses(u.uid)).toHaveLength(4)
  })

  it('charges a EUR subscription in RON at the rate of each due date; skips it when no rate is available', async () => {
    const u = await newUser()
    await sub(u.uid, 'eur', { currency: 'EUR', amountCents: 1000, nextDueDate: '2026-10-10' })
    const rates: Record<string, number> = { '2026-10-10': 5.0, '2026-11-10': 5.1 }
    const r = await recordDueSubscriptions(db, u.uid, async (_c, date) => ({ rate: rates[date]!, rateDate: date }), NOW)
    expect(r.paymentsCreated).toBe(2)
    const e = (await expenses(u.uid)).sort((a, b) => String(a.date).localeCompare(String(b.date)))
    expect(e.map((x) => [x.date, x.amountCents, x.currency, x.originalAmountCents])).toEqual([['2026-10-10', 5000, 'EUR', 1000], ['2026-11-10', 5100, 'EUR', 1000]])

    await sub(u.uid, 'usd', { currency: 'USD' })
    const none = await recordDueSubscriptions(db, u.uid, async () => { throw new Error('no rate') }, NOW)
    expect(none).toEqual({ paymentsCreated: 0, skippedNoRate: 1 })
    expect((await getDoc(doc(db, 'users', u.uid, 'subscriptions', 'usd'))).data()!.nextDueDate).toBe('2026-11-10') // untouched, retried next time
  })

  it('works with a subscription created through the normal service', async () => {
    const u = await newUser()
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10)
    await createSubscription(db, u.uid, { name: 'Spotify', amountCents: 999, cycle: 'monthly', nextDueDate: tomorrow, categoryId: 'entertainment' })
    expect((await recordDueSubscriptions(db, u.uid)).paymentsCreated).toBe(0) // not due yet
  })

  it('only touches the signed-in user', async () => {
    const a = await newUser()
    await sub(a.uid, 's1')
    await newUser() // now signed in as B
    await expect(recordDueSubscriptions(db, a.uid, undefined, NOW)).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
