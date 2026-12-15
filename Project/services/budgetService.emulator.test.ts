import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection } from 'firebase/firestore'
import type { Budget } from '../app/types'
import { register } from './authService'
import {
  setMonthlyBudget, setCategoryLimit, removeCategoryLimit, subscribeToMonthlyBudget, subscribeToCategoryLimits,
} from './budgetService'

const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-app' }, 'budgets')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `g${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')

describe('budgetService (emulator)', () => {
  it('sets, changes and removes the monthly budget without touching the rest of the profile', async () => {
    const u = await newUser()
    let budget: number | null | undefined
    const stop = subscribeToMonthlyBudget(db, u.uid, (b) => { budget = b })
    await expect.poll(() => budget).toBeNull()
    await setMonthlyBudget(db, u.uid, 450000)
    await expect.poll(() => budget).toBe(450000)
    await setMonthlyBudget(db, u.uid, 500000)
    await expect.poll(() => budget).toBe(500000)
    await setMonthlyBudget(db, u.uid, null)
    await expect.poll(() => budget).toBeNull()
    stop()
  })

  it('category limits: set, overwrite (one per category) and remove', async () => {
    const u = await newUser()
    let limits: Budget[] = []
    const stop = subscribeToCategoryLimits(db, u.uid, (l) => { limits = l })
    await setCategoryLimit(db, u.uid, 'food', 80000)
    await setCategoryLimit(db, u.uid, 'food', 90000)
    await setCategoryLimit(db, u.uid, 'transport', 20000)
    await expect.poll(() => limits.length).toBe(2)
    expect(limits.find((l) => l.categoryId === 'food')?.limitCents).toBe(90000)
    await removeCategoryLimit(db, u.uid, 'transport')
    await expect.poll(() => limits.length).toBe(1)
    stop()
  })

  it('rejects zero, negative and fractional amounts', async () => {
    const u = await newUser()
    for (const v of [0, -100, 10.5]) {
      await expect(setMonthlyBudget(db, u.uid, v)).rejects.toThrow(/greater than 0/)
      await expect(setCategoryLimit(db, u.uid, 'food', v)).rejects.toThrow(/greater than 0/)
    }
    expect((await getDocs(collection(db, 'users', u.uid, 'budgets'))).size).toBe(0)
  })

  it('security rules: another user cannot read or change my budget', async () => {
    const a = await newUser()
    await setCategoryLimit(db, a.uid, 'food', 1000)
    await newUser()
    await expect(setMonthlyBudget(db, a.uid, 1000)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(getDocs(collection(db, 'users', a.uid, 'budgets'))).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
