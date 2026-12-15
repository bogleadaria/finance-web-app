import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, getDocs, collection, doc, getDoc } from 'firebase/firestore'
import { register } from './authService'
import {
  createBill, updateBill, cancelBill, reactivateBill, deleteBill, markBillAsPaid, subscribeToBills,
  type BillInput, type BillWithId,
} from './billService'

const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-app' }, 'bills')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)

const input: BillInput = { name: 'Rent', expectedAmountCents: 45000, cycle: 'monthly', nextDueDate: '2026-01-31', categoryId: 'housing' }
const newUser = () => register(auth, db, `b${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')

describe('billService (emulator)', () => {
  it('creates, lists in real time, edits, cancels, reactivates and deletes', async () => {
    const user = await newUser()
    let latest: BillWithId[] = []
    const stop = subscribeToBills(db, user.uid, (b) => { latest = b })
    const id = await createBill(db, user.uid, input)
    await expect.poll(() => latest.length).toBe(1)
    expect(latest[0]).toMatchObject({ name: 'Rent', status: 'active', expectedAmountCents: 45000 })

    await updateBill(db, user.uid, id, { ...input, name: 'Rent flat', expectedAmountCents: undefined })
    await expect.poll(() => latest[0]?.name).toBe('Rent flat')
    expect(latest[0]?.expectedAmountCents).toBeUndefined()

    await cancelBill(db, user.uid, id)
    await expect.poll(() => latest[0]?.status).toBe('cancelled')
    await reactivateBill(db, user.uid, id)
    await expect.poll(() => latest[0]?.status).toBe('active')

    await deleteBill(db, user.uid, id)
    await expect.poll(() => latest.length).toBe(0)
    stop()
  })

  it('markBillAsPaid saves the payment, the expense and moves the due date', async () => {
    const user = await newUser()
    const id = await createBill(db, user.uid, input) // due 2026-01-31, estimate 450.00
    await markBillAsPaid(db, user.uid, id, 47250, '2026-02-01') // paid a different amount than the estimate

    const bill = (await getDoc(doc(db, 'users', user.uid, 'bills', id))).data()!
    expect(bill.nextDueDate).toBe('2026-02-28') // month-end handling
    const payments = await getDocs(collection(db, 'users', user.uid, 'bills', id, 'payments'))
    expect(payments.size).toBe(1)
    expect(payments.docs[0]!.data()).toMatchObject({ amountCents: 47250 })
    const expenses = await getDocs(collection(db, 'users', user.uid, 'expenses'))
    expect(expenses.size).toBe(1)
    expect(expenses.docs[0]!.data()).toMatchObject({ source: 'bill', billId: id, amountCents: 47250, date: '2026-02-01', categoryId: 'housing' })
    expect(payments.docs[0]!.data().expenseId).toBe(expenses.docs[0]!.id)
  })

  it('markBillAsPaid rejects invalid amounts, future dates and cancelled bills, writing nothing', async () => {
    const user = await newUser()
    const id = await createBill(db, user.uid, input)
    await expect(markBillAsPaid(db, user.uid, id, 0)).rejects.toThrow(/greater than 0/)
    await expect(markBillAsPaid(db, user.uid, id, -100)).rejects.toThrow(/greater than 0/)
    await expect(markBillAsPaid(db, user.uid, id, 1000, '2999-01-01')).rejects.toThrow(/future/)
    await cancelBill(db, user.uid, id)
    await expect(markBillAsPaid(db, user.uid, id, 1000)).rejects.toThrow(/cancelled/)
    expect((await getDocs(collection(db, 'users', user.uid, 'expenses'))).size).toBe(0)
    expect((await getDocs(collection(db, 'users', user.uid, 'bills', id, 'payments'))).size).toBe(0)
  })

  it('security rules: another user cannot read or pay my bill', async () => {
    const a = await newUser()
    const id = await createBill(db, a.uid, input)
    await newUser() // signs in as B
    await expect(getDocs(collection(db, 'users', a.uid, 'bills'))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(markBillAsPaid(db, a.uid, id, 1000)).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('paying a bill in EUR saves RON in the expense and payment, with the rate used', async () => {
    const user = await newUser()
    const id = await createBill(db, user.uid, { ...input, currency: 'EUR', expectedAmountCents: 9000 })
    await markBillAsPaid(db, user.uid, id, 9250, '2026-02-02', 'EUR', { rate: 5.0123, rateDate: '2026-02-02' })
    const expense = (await getDocs(collection(db, 'users', user.uid, 'expenses'))).docs[0]!.data()
    expect(expense).toMatchObject({ amountCents: 46364, currency: 'EUR', originalAmountCents: 9250, fxRate: 5.0123, fxDate: '2026-02-02', source: 'bill' })
    const payment = (await getDocs(collection(db, 'users', user.uid, 'bills', id, 'payments'))).docs[0]!.data()
    expect(payment).toMatchObject({ amountCents: 46364, originalAmountCents: 9250, currency: 'EUR' })
    await expect(markBillAsPaid(db, user.uid, id, 1000, '2026-02-02', 'USD')).rejects.toThrow(/Exchange rate/)
  })
})
