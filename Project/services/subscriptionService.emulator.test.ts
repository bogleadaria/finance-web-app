import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection } from 'firebase/firestore'
import { register } from './authService'
import {
  createSubscription, updateSubscription, cancelSubscription, deleteSubscription, subscribeToSubscriptions,
  type SubscriptionInput, type SubscriptionWithId,
} from './subscriptionService'

const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-app' }, 'subs')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)

const future = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)
const input: SubscriptionInput = { name: 'Spotify', amountCents: 999, cycle: 'monthly', nextDueDate: future, categoryId: 'entertainment' }

describe('subscriptionService (emulator)', () => {
  it('creates, lists in real time, edits, cancels and deletes', async () => {
    const user = await register(auth, db, `s${Date.now()}@test.dev`, 'secret123')
    let latest: SubscriptionWithId[] = []
    const stop = subscribeToSubscriptions(db, user.uid, (s) => { latest = s })
    const id = await createSubscription(db, user.uid, input)
    await expect.poll(() => latest.length).toBe(1)
    expect(latest[0]).toMatchObject({ name: 'Spotify', status: 'active', source: 'manual' })

    await updateSubscription(db, user.uid, id, { ...input, name: 'Spotify Duo', amountCents: 1499 })
    await expect.poll(() => latest[0]?.name).toBe('Spotify Duo')

    await cancelSubscription(db, user.uid, id)
    await expect.poll(() => latest[0]?.status).toBe('cancelled')
    expect(latest[0]?.cancelledAt).toBeTruthy()

    await deleteSubscription(db, user.uid, id)
    await expect.poll(() => latest.length).toBe(0)
    stop()
  })

  it('rejects an invalid subscription before writing', async () => {
    const user = await register(auth, db, `s${Date.now()}b@test.dev`, 'secret123')
    await expect(createSubscription(db, user.uid, { ...input, nextDueDate: '2020-01-01' })).rejects.toThrow(/today or later/)
  })

  it('security rules: a user cannot read or write another user\'s subscriptions', async () => {
    const a = await register(auth, db, `a${Date.now()}@test.dev`, 'secret123')
    await createSubscription(db, a.uid, input)
    await register(auth, db, `b${Date.now()}@test.dev`, 'secret123') // signs in as B
    await expect(getDocs(collection(db, 'users', a.uid, 'subscriptions'))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(createSubscription(db, a.uid, input)).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
