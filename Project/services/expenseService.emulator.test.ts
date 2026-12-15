import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection } from 'firebase/firestore'
import { register } from './authService'
import { createBill, markBillAsPaid } from './billService'
import { createExpense, updateExpense, deleteExpense, subscribeToExpenses, type ExpenseWithId } from './expenseService'
import { createCategory, deleteCategory, subscribeToCategories, type CategoryView } from './categoryService'

const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-app' }, 'expenses')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `e${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')

describe('expenseService (emulator)', () => {
  it('creates, edits and deletes an expense, listed newest first in real time', async () => {
    const u = await newUser()
    let latest: ExpenseWithId[] = []
    const stop = subscribeToExpenses(db, u.uid, (l) => { latest = l })
    const a = await createExpense(db, u.uid, { amountCents: 450, date: '2026-11-01', categoryId: 'food', description: 'Lunch' })
    await createExpense(db, u.uid, { amountCents: 999, date: '2026-11-05', categoryId: 'transport' })
    await expect.poll(() => latest.length).toBe(2)
    expect(latest.map((e) => e.date)).toEqual(['2026-11-05', '2026-11-01'])
    expect(latest[1]).toMatchObject({ source: 'manual', description: 'Lunch' })

    await updateExpense(db, u.uid, a, { amountCents: 500, date: '2026-11-01', categoryId: 'food' })
    await expect.poll(() => latest.find((e) => e.id === a)?.amountCents).toBe(500)
    expect(latest.find((e) => e.id === a)?.description).toBeUndefined() // cleared
    expect(latest.find((e) => e.id === a)?.source).toBe('manual') // untouched

    await deleteExpense(db, u.uid, a)
    await expect.poll(() => latest.length).toBe(1)
    stop()
  })

  it('shows bill expenses in the same list', async () => {
    const u = await newUser()
    let latest: ExpenseWithId[] = []
    const stop = subscribeToExpenses(db, u.uid, (l) => { latest = l })
    const billId = await createBill(db, u.uid, { name: 'Rent', cycle: 'monthly', nextDueDate: '2026-11-01', categoryId: 'housing' })
    await markBillAsPaid(db, u.uid, billId, 45000, '2026-11-01')
    await createExpense(db, u.uid, { amountCents: 300, date: '2026-11-02', categoryId: 'food' })
    await expect.poll(() => latest.length).toBe(2)
    expect(latest.map((e) => e.source).sort()).toEqual(['bill', 'manual'])
    stop()
  })

  it('custom categories: create, and block deleting one that is in use', async () => {
    const u = await newUser()
    let cats: CategoryView[] = []
    const stop = subscribeToCategories(db, u.uid, (c) => { cats = c })
    const id = await createCategory(db, u.uid, { name: 'Pets', color: '#22c55e', icon: '🐶' }, [])
    await expect.poll(() => cats.length).toBe(1)
    await createExpense(db, u.uid, { amountCents: 1200, date: '2026-11-03', categoryId: id })
    await expect(deleteCategory(db, u.uid, id)).rejects.toThrow(/used by your expenses/)
    const exp = await getDocs(collection(db, 'users', u.uid, 'expenses'))
    await deleteExpense(db, u.uid, exp.docs[0]!.id)
    await deleteCategory(db, u.uid, id)
    await expect.poll(() => cats.length).toBe(0)
    stop()
  })

  it('security rules: another user cannot read my expenses', async () => {
    const a = await newUser()
    await createExpense(db, a.uid, { amountCents: 100, date: '2026-11-01', categoryId: 'food' })
    await newUser()
    await expect(getDocs(collection(db, 'users', a.uid, 'expenses'))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('stores a EUR expense in RON with the original amount and the rate used', async () => {
    const u = await newUser()
    const id = await createExpense(db, u.uid, { amountCents: 2000, currency: 'EUR', date: '2026-11-10', categoryId: 'food' }, { rate: 4.9765, rateDate: '2026-11-10' })
    let latest: ExpenseWithId[] = []
    const stop = subscribeToExpenses(db, u.uid, (l) => { latest = l })
    await expect.poll(() => latest.length).toBe(1)
    expect(latest[0]).toMatchObject({ amountCents: 9953, currency: 'EUR', originalAmountCents: 2000, fxRate: 4.9765, fxDate: '2026-11-10' })

    // editing to RON removes the conversion details
    await updateExpense(db, u.uid, id, { amountCents: 5000, date: '2026-11-10', categoryId: 'food' })
    await expect.poll(() => latest[0]?.amountCents).toBe(5000)
    expect(latest[0]?.currency).toBeUndefined()
    expect(latest[0]?.originalAmountCents).toBeUndefined()
    stop()
  })

  it('refuses a foreign-currency expense without a rate, and writes nothing', async () => {
    const u = await newUser()
    await expect(createExpense(db, u.uid, { amountCents: 2000, currency: 'USD', date: '2026-11-10', categoryId: 'food' })).rejects.toThrow(/Exchange rate/)
    expect((await getDocs(collection(db, 'users', u.uid, 'expenses'))).size).toBe(0)
  })
})
