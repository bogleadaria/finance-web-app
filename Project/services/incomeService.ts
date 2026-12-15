import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, updateDoc,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Income, IsoDate } from '../app/types'
import { isSupportedCurrency } from '../utils/currencies'
import { toStoredMoney, type FxQuote } from '../utils/money'

export interface IncomeInput {
  amountCents: number // in `currency`, converted to RON with `fx` when stored
  currency?: string
  date: IsoDate
  description?: string
  type: Income['type']
}
export type IncomeWithId = Income & { id: string }

const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'income')

export function validateIncome(input: IncomeInput): string[] {
  const errors: string[] = []
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('Amount must be greater than 0.')
  if (input.currency && !isSupportedCurrency(input.currency)) errors.push('Unsupported currency.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date ?? '')) errors.push('Date is required.')
  if (!['salary', 'other'].includes(input.type)) errors.push('Choose a type.')
  if ((input.description?.length ?? 0) > 200) errors.push('Description must have at most 200 characters.')
  return errors
}

function data(input: IncomeInput, fx?: FxQuote) {
  const errors = validateIncome(input)
  if (errors.length) throw new Error(errors.join(' '))
  const out: Record<string, unknown> = { ...toStoredMoney(input.amountCents, input.currency, fx), date: input.date, type: input.type }
  if (input.description?.trim()) out.description = input.description.trim()
  return out
}

export async function createIncome(db: Firestore, uid: string, input: IncomeInput, fx?: FxQuote): Promise<string> {
  return (await addDoc(col(db, uid), { ...data(input, fx), source: 'manual', createdAt: new Date().toISOString() })).id
}

export async function updateIncome(db: Firestore, uid: string, id: string, input: IncomeInput, fx?: FxQuote): Promise<void> {
  const d = data(input, fx)
  await updateDoc(doc(col(db, uid), id), {
    ...d,
    ...(d.currency ? {} : { currency: deleteField(), originalAmountCents: deleteField(), fxRate: deleteField(), fxDate: deleteField() }),
    ...(d.description ? {} : { description: deleteField() }),
  })
}

export const deleteIncome = (db: Firestore, uid: string, id: string): Promise<void> => deleteDoc(doc(col(db, uid), id))

export function subscribeToIncome(db: Firestore, uid: string, onData: (l: IncomeWithId[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(query(col(db, uid), orderBy('date', 'desc')), (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Income) })))
  }, onError)
}

/** Salary-like words, so imported income can be labelled. */
export function guessIncomeType(description: string): Income['type'] {
  return /SALAR|SALARY|WAGE|PAYROLL|BURSA|STIPEND/i.test(description) ? 'salary' : 'other'
}
