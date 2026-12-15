import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection } from 'firebase/firestore'
import { register } from './authService'
import { createSubscription, subscribeToSubscriptions, type SubscriptionWithId } from './subscriptionService'
import {
  connectSandboxBank, importCsv, disconnectSource, deleteImportedData, refreshDetections, subscribeToSources,
  type SourceWithId,
} from './importService'
import {
  subscribeToDetected, confirmDetected, dismissDetected, mergeDetected, confirmAll, toSubscriptionInput, type DetectedWithId,
} from './detectedService'

const app = initializeApp({ apiKey: 'demo-key', projectId: process.env.GCLOUD_PROJECT ?? 'demo-app' }, 'import')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `i${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')
const TODAY = new Date().toISOString().slice(0, 10)
const count = async (uid: string, name: string) => (await getDocs(collection(db, 'users', uid, name))).size

function watchDetected(uid: string) {
  const state = { list: [] as DetectedWithId[] }
  const stop = subscribeToDetected(db, uid, (l) => { state.list = l })
  return { state, stop }
}

describe('Smart Import (emulator)', () => {
  it('connecting the sandbox bank needs consent, then proposes the repeating charges', async () => {
    const u = await newUser()
    await expect(connectSandboxBank(db, u.uid, false)).rejects.toThrow(/agree/)
    expect(await count(u.uid, 'transactions')).toBe(0)

    const { state, stop } = watchDetected(u.uid)
    const r = await connectSandboxBank(db, u.uid, true)
    expect(r.added).toBeGreaterThan(50)
    await expect.poll(() => state.list.length).toBe(6)
    expect(state.list.map((d) => d.name)).toContain('Netflix')
    expect(state.list.every((d) => d.status === 'pending' && d.nextDueDate >= TODAY)).toBe(true)
    stop()

    const sources = (await getDocs(collection(db, 'users', u.uid, 'importSources'))).docs.map((d) => d.data())
    expect(sources[0]).toMatchObject({ type: 'sandbox', status: 'active', transactionCount: r.added })
    expect(sources[0]!.consentGivenAt).toBeTruthy()
    expect(sources[0]!.consentText).toMatch(/disconnect/)
    await expect(connectSandboxBank(db, u.uid, true)).rejects.toThrow(/already connected/)
  })

  it('confirm creates a normal active subscription (source detected) that auto-pay can charge; a second confirm is refused', async () => {
    const u = await newUser()
    await connectSandboxBank(db, u.uid, true)
    const { state, stop } = watchDetected(u.uid)
    await expect.poll(() => state.list.length).toBeGreaterThan(0)
    const netflix = state.list.find((d) => d.name === 'Netflix')!

    // the user edits the amount before confirming
    const input = { ...toSubscriptionInput(netflix), amountCents: 5499 }
    const subId = await confirmDetected(db, u.uid, netflix.id, input)
    let subs: SubscriptionWithId[] = []
    const stopSubs = subscribeToSubscriptions(db, u.uid, (s) => { subs = s })
    await expect.poll(() => subs.length).toBe(1)
    expect(subs[0]).toMatchObject({ id: subId, name: 'Netflix', amountCents: 5499, status: 'active', source: 'detected', cycle: 'monthly' })
    expect(subs[0]!.nextDueDate >= TODAY).toBe(true)
    await expect.poll(() => state.list.find((d) => d.id === netflix.id)?.status).toBe('confirmed')
    await expect(confirmDetected(db, u.uid, netflix.id)).rejects.toThrow(/already handled/)
    stop(); stopSubs()
  })

  it('a dismissed proposal is remembered and not proposed again; pending ones are refreshed', async () => {
    const u = await newUser()
    await connectSandboxBank(db, u.uid, true)
    const { state, stop } = watchDetected(u.uid)
    await expect.poll(() => state.list.length).toBe(6)
    const gym = state.list.find((d) => d.name.startsWith('World Class'))!
    await dismissDetected(db, u.uid, gym.id)
    await expect.poll(() => state.list.find((d) => d.id === gym.id)?.status).toBe('dismissed')

    await refreshDetections(db, u.uid)
    await new Promise((r) => setTimeout(r, 300))
    expect(state.list).toHaveLength(6)
    expect(state.list.find((d) => d.id === gym.id)?.status).toBe('dismissed')
    stop()
  })

  it('merge links a proposal to a subscription the user already has, without creating a new one', async () => {
    const u = await newUser()
    const future = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10)
    const existing = await createSubscription(db, u.uid, { name: 'Netflix Standard', amountCents: 4000, cycle: 'monthly', nextDueDate: future, categoryId: 'entertainment' })
    await connectSandboxBank(db, u.uid, true)
    const { state, stop } = watchDetected(u.uid)
    await expect.poll(() => state.list.length).toBe(6)
    const netflix = state.list.find((d) => d.name === 'Netflix')!
    await mergeDetected(db, u.uid, netflix.id, existing)
    await expect.poll(() => state.list.find((d) => d.id === netflix.id)?.mergedIntoId).toBe(existing)
    expect(await count(u.uid, 'subscriptions')).toBe(1)
    await expect(mergeDetected(db, u.uid, netflix.id, 'does-not-exist')).rejects.toThrow(/no longer exists/)
    stop()
  })

  it('confirm all turns every pending proposal into a subscription', async () => {
    const u = await newUser()
    await connectSandboxBank(db, u.uid, true)
    const { state, stop } = watchDetected(u.uid)
    await expect.poll(() => state.list.length).toBe(6)
    const r = await confirmAll(db, u.uid, state.list)
    expect(r).toEqual({ confirmed: 6, failed: [] })
    expect(await count(u.uid, 'subscriptions')).toBe(6)
    stop()
  })

  it('imports a CSV, reports invalid rows, and importing the same file again adds nothing', async () => {
    const u = await newUser()
    const d = (back: number) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10)
    const csv = [
      'Date,Description,Amount,Currency',
      `${d(65)},NETFLIX.COM,-49.99,RON`, `${d(35)},NETFLIX.COM,-49.99,RON`, `${d(5)},NETFLIX.COM,-49.99,RON`,
      `${d(10)},SALARY,5000,RON`, 'not-a-date,COFFEE,-10,RON', `${d(3)},COFFEE,abc,RON`,
    ].join('\n')
    const { state, stop } = watchDetected(u.uid)
    const r = await importCsv(db, u.uid, csv, 'statement.csv')
    expect(r).toMatchObject({ added: 4, duplicates: 0, proposed: 1, expensesCreated: 3, incomeCreated: 1 }) // the salary is income now
    expect(r.parse.invalidRows.map((x) => x.line)).toEqual([6, 7])
    expect(r.parse.incoming).toHaveLength(1)
    await expect.poll(() => state.list.length).toBe(1)
    expect(state.list[0]).toMatchObject({ name: 'Netflix', occurrences: 3, confidence: 'high' })

    const again = await importCsv(db, u.uid, csv, 'statement-again.csv')
    expect(again).toMatchObject({ added: 0, duplicates: 4, sourceId: null })
    expect(await count(u.uid, 'importSources')).toBe(1) // no empty source left behind
    expect(await count(u.uid, 'transactions')).toBe(4)
    stop()
  })

  it('a file with no usable rows imports nothing and says why', async () => {
    const u = await newUser()
    const r = await importCsv(db, u.uid, 'foo,bar\n1,2', 'junk.csv')
    expect(r.added).toBe(0)
    expect(r.parse.invalidRows[0]!.reason).toMatch(/Could not find/)
    expect(await count(u.uid, 'importSources')).toBe(0)
  })

  it('disconnect keeps the data, delete removes the transactions and proposals but keeps confirmed subscriptions', async () => {
    const u = await newUser()
    const { sourceId } = await connectSandboxBank(db, u.uid, true)
    const { state, stop } = watchDetected(u.uid)
    await expect.poll(() => state.list.length).toBe(6)
    await confirmDetected(db, u.uid, state.list.find((d) => d.name === 'Netflix')!.id)

    let sources: SourceWithId[] = []
    const stopSources = subscribeToSources(db, u.uid, (s) => { sources = s })
    await disconnectSource(db, u.uid, sourceId)
    await expect.poll(() => sources[0]?.status).toBe('disconnected')
    expect(sources[0]!.disconnectedAt).toBeTruthy()
    expect(await count(u.uid, 'transactions')).toBeGreaterThan(0)

    const r = await deleteImportedData(db, u.uid, sourceId)
    expect(r.transactions).toBeGreaterThan(50)
    expect(await count(u.uid, 'transactions')).toBe(0)
    expect(await count(u.uid, 'detected')).toBe(0)
    expect(await count(u.uid, 'importSources')).toBe(0)
    expect(await count(u.uid, 'subscriptions')).toBe(1) // the user's own subscription stays
    stop(); stopSources()
  })

  it('security rules: another user cannot read or delete my imported data', async () => {
    const a = await newUser()
    const { sourceId } = await connectSandboxBank(db, a.uid, true)
    await newUser()
    await expect(getDocs(collection(db, 'users', a.uid, 'transactions'))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(deleteImportedData(db, a.uid, sourceId)).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
