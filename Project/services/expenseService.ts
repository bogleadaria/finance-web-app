import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, updateDoc,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Expense, IsoDate } from '../app/types'

export interface ExpenseInput {
  amountCents: number
  date: IsoDate
  categoryId: string
  description?: string
}

export type ExpenseWithId = Expense & { id: string }

const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'expenses')

export function validateExpense(input: ExpenseInput): string[] {
  const errors: string[] = []
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('Amount must be greater than 0.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '')) errors.push('Date is required.')
  if (!input.categoryId) errors.push('Choose a category.')
  if ((input.description?.length ?? 0) > 200) errors.push('Description must have at most 200 characters.')
  return errors
}

function clean(input: ExpenseInput) {
  const out: Record<string, unknown> = { amountCents: input.amountCents, date: input.date, categoryId: input.categoryId }
  if (input.description?.trim()) out.description = input.description.trim()
  return out
}

function assertValid(input: ExpenseInput) {
  const errors = validateExpense(input)
  if (errors.length) throw new Error(errors.join(' '))
}

export async function createExpense(db: Firestore, uid: string, input: ExpenseInput): Promise<string> {
  assertValid(input)
  const ref = await addDoc(col(db, uid), { ...clean(input), source: 'manual', createdAt: new Date().toISOString() })
  return ref.id
}

/** Updates the editable fields only, so `source`, `billId` and `subscriptionId` are never changed. */
export async function updateExpense(db: Firestore, uid: string, id: string, input: ExpenseInput): Promise<void> {
  assertValid(input)
  await updateDoc(doc(col(db, uid), id), {
    ...clean(input), ...(input.description?.trim() ? {} : { description: deleteField() }),
  })
}

export const deleteExpense = (db: Firestore, uid: string, id: string): Promise<void> =>
  deleteDoc(doc(col(db, uid), id))

/** Real-time list, newest first. Includes expenses created by bills and subscriptions. */
export function subscribeToExpenses(
  db: Firestore, uid: string,
  onData: (list: ExpenseWithId[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, uid), orderBy('date', 'desc')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Expense) }))),
    onError,
  )
}
