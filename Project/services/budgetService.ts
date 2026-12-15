import {
  collection, deleteDoc, deleteField, doc, onSnapshot, setDoc,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Budget, UserProfile } from '../app/types'
import { validateBudgetAmount } from '../utils/budget'

const budgetsCol = (db: Firestore, uid: string) => collection(db, 'users', uid, 'budgets')

/** Total monthly budget in RON, stored on the user profile. Pass null to remove it. */
export async function setMonthlyBudget(db: Firestore, uid: string, cents: number | null): Promise<void> {
  if (cents !== null) {
    const errors = validateBudgetAmount(cents)
    if (errors.length) throw new Error(errors.join(' '))
  }
  await setDoc(doc(db, 'users', uid), { monthlyBudgetCents: cents === null ? deleteField() : cents }, { merge: true })
}

/** Recurring monthly limit for one category, in RON. The document id is the category id. */
export async function setCategoryLimit(db: Firestore, uid: string, categoryId: string, limitCents: number): Promise<void> {
  if (!categoryId) throw new Error('Choose a category.')
  const errors = validateBudgetAmount(limitCents)
  if (errors.length) throw new Error(errors.join(' '))
  const data: Budget = { categoryId, limitCents }
  await setDoc(doc(budgetsCol(db, uid), categoryId), data)
}

export const removeCategoryLimit = (db: Firestore, uid: string, categoryId: string): Promise<void> =>
  deleteDoc(doc(budgetsCol(db, uid), categoryId))

export function subscribeToMonthlyBudget(
  db: Firestore, uid: string, onData: (cents: number | null) => void, onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    onData((snap.data() as UserProfile | undefined)?.monthlyBudgetCents ?? null)
  }, onError)
}

export function subscribeToCategoryLimits(
  db: Firestore, uid: string, onData: (limits: Budget[]) => void, onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(budgetsCol(db, uid), (snap) => onData(snap.docs.map((d) => d.data() as Budget)), onError)
}
