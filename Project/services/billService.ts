import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, runTransaction, updateDoc,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Bill, BillPayment, Cycle, Expense, IsoDate } from '../app/types'
import { getNextDueDate } from '../utils/recurrence'
import { isSupportedCurrency } from '../utils/currencies'
import { toStoredMoney, type FxQuote } from '../utils/money'

export interface BillInput {
  name: string
  expectedAmountCents?: number // optional estimate, in `currency`
  currency?: string // defaults to RON
  cycle: Cycle
  nextDueDate: IsoDate // may be in the past (overdue)
  categoryId: string
  notes?: string
  logoUrl?: string
}

export type BillWithId = Bill & { id: string }

const CYCLES: Cycle[] = ['weekly', 'monthly', 'yearly']
const todayIso = () => new Date().toISOString().slice(0, 10)
const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'bills')

export function validateBill(input: BillInput): string[] {
  const errors: string[] = []
  if (!input.name?.trim()) errors.push('Name is required.')
  else if (input.name.trim().length > 80) errors.push('Name must have at most 80 characters.')
  const est = input.expectedAmountCents
  if (est !== undefined && (!Number.isInteger(est) || est <= 0)) errors.push('Estimated amount must be greater than 0, or left empty.')
  if (input.currency && !isSupportedCurrency(input.currency)) errors.push('Unsupported currency.')
  if (!CYCLES.includes(input.cycle)) errors.push('Choose weekly, monthly or yearly.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextDueDate ?? '')) errors.push('Next due date is required.')
  if (!input.categoryId) errors.push('Choose a category.')
  return errors
}

function clean(input: BillInput) {
  const out: Record<string, unknown> = {
    name: input.name.trim(), currency: input.currency ?? 'RON', cycle: input.cycle, nextDueDate: input.nextDueDate, categoryId: input.categoryId,
  }
  if (input.expectedAmountCents !== undefined) out.expectedAmountCents = input.expectedAmountCents
  if (input.notes?.trim()) out.notes = input.notes.trim()
  if (input.logoUrl) out.logoUrl = input.logoUrl
  return out
}

function assertValid(input: BillInput) {
  const errors = validateBill(input)
  if (errors.length) throw new Error(errors.join(' '))
}

export async function createBill(db: Firestore, uid: string, input: BillInput): Promise<string> {
  assertValid(input)
  const ref = await addDoc(col(db, uid), { ...clean(input), status: 'active', createdAt: new Date().toISOString() })
  return ref.id
}

export async function updateBill(db: Firestore, uid: string, id: string, input: BillInput): Promise<void> {
  assertValid(input)
  // Clearing the estimate in the form must remove the stored one
  const data = { ...clean(input), ...(input.expectedAmountCents === undefined ? { expectedAmountCents: deleteField() } : {}) }
  await updateDoc(doc(col(db, uid), id), data)
}

export async function cancelBill(db: Firestore, uid: string, id: string): Promise<void> {
  await updateDoc(doc(col(db, uid), id), { status: 'cancelled', cancelledAt: new Date().toISOString() })
}

export async function reactivateBill(db: Firestore, uid: string, id: string): Promise<void> {
  await updateDoc(doc(col(db, uid), id), { status: 'active', cancelledAt: deleteField() })
}

export const deleteBill = (db: Firestore, uid: string, id: string): Promise<void> =>
  deleteDoc(doc(col(db, uid), id))

/**
 * Marks the current due date of a bill as paid, in one transaction:
 * saves the payment, creates the matching expense (source = bill) and moves the due date one cycle ahead.
 * `paidDate` is "YYYY-MM-DD", defaults to today, and cannot be in the future.
 * `amountPaidCents` is in `currency` (RON by default). For other currencies `fx` is the BNR rate
 * valid on `paidDate`; the expense is saved in RON and keeps the original amount and the rate.
 */
export async function markBillAsPaid(
  db: Firestore, uid: string, id: string, amountPaidCents: number, paidDate: IsoDate = todayIso(),
  currency: string = 'RON', fx?: FxQuote,
): Promise<void> {
  if (!isSupportedCurrency(currency)) throw new Error('Unsupported currency.')
  if (!Number.isInteger(amountPaidCents) || amountPaidCents <= 0) throw new Error('Amount paid must be greater than 0.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidDate)) throw new Error('Payment date is required.')
  if (paidDate > todayIso()) throw new Error('Payment date cannot be in the future.')

  const billRef = doc(col(db, uid), id)
  const paymentRef = doc(collection(billRef, 'payments'))
  const expenseRef = doc(collection(db, 'users', uid, 'expenses'))

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(billRef)
    if (!snap.exists()) throw new Error('This bill no longer exists.')
    const bill = snap.data() as Bill
    if (bill.status !== 'active') throw new Error('A cancelled bill cannot be paid. Reactivate it first.')

    const nowIso = new Date().toISOString()
    const money = toStoredMoney(amountPaidCents, currency, fx)
    const payment: BillPayment = { paidAt: `${paidDate}T${nowIso.slice(11)}`, ...money, expenseId: expenseRef.id }
    const expense: Expense = {
      ...money, date: paidDate, categoryId: bill.categoryId,
      description: bill.name, source: 'bill', billId: id, createdAt: nowIso,
    }
    tx.set(paymentRef, payment)
    tx.set(expenseRef, expense)
    tx.update(billRef, { nextDueDate: getNextDueDate(bill.nextDueDate, bill.cycle) })
  })
}

/** Real-time list ordered by next due date. */
export function subscribeToBills(
  db: Firestore, uid: string,
  onData: (bills: BillWithId[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, uid), orderBy('nextDueDate')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Bill) }))),
    onError,
  )
}
