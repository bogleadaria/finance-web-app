import {
  addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, updateDoc,
  type Firestore, type Unsubscribe,
} from 'firebase/firestore'
import type { Cycle, IsoDate, Subscription } from '../app/types'
import { isSupportedCurrency } from '../utils/currencies'

/** What the form edits. Everything else (status, source, createdAt) is managed here. */
export interface SubscriptionInput {
  name: string
  amountCents: number // in `currency`
  currency?: string // defaults to RON
  cycle: Cycle
  nextDueDate: IsoDate
  categoryId: string
  notes?: string
  logoUrl?: string
}

export type SubscriptionWithId = Subscription & { id: string }

const CYCLES: Cycle[] = ['weekly', 'monthly', 'yearly']
const todayIso = () => new Date().toISOString().slice(0, 10)
const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'subscriptions')

/** Returns a list of error messages, empty when valid. `today` is injectable for tests. */
export function validateSubscription(input: SubscriptionInput, today: IsoDate = todayIso()): string[] {
  const errors: string[] = []
  if (!input.name?.trim()) errors.push('Name is required.')
  else if (input.name.trim().length > 80) errors.push('Name must have at most 80 characters.')
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) errors.push('Amount must be greater than 0.')
  if (input.currency && !isSupportedCurrency(input.currency)) errors.push('Unsupported currency.')
  if (!CYCLES.includes(input.cycle)) errors.push('Choose weekly, monthly or yearly.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextDueDate ?? '')) errors.push('Next due date is required.')
  else if (input.nextDueDate < today) errors.push('Next due date must be today or later.')
  if (!input.categoryId) errors.push('Choose a category.')
  return errors
}

/** Removes undefined values (Firestore rejects them) and trims text. */
function clean(input: SubscriptionInput) {
  const out: Record<string, unknown> = {
    name: input.name.trim(),
    amountCents: input.amountCents,
    currency: input.currency ?? 'RON',
    cycle: input.cycle,
    nextDueDate: input.nextDueDate,
    categoryId: input.categoryId,
  }
  if (input.notes?.trim()) out.notes = input.notes.trim()
  if (input.logoUrl) out.logoUrl = input.logoUrl
  return out
}

function assertValid(input: SubscriptionInput) {
  const errors = validateSubscription(input)
  if (errors.length) throw new Error(errors.join(' '))
}

/** The document to store for a new subscription. Throws when the input is invalid. */
export function newSubscriptionData(input: SubscriptionInput, source: Subscription['source'] = 'manual') {
  assertValid(input)
  return { ...clean(input), status: 'active', source, createdAt: new Date().toISOString() }
}

export const subscriptionsCollection = col

export async function createSubscription(db: Firestore, uid: string, input: SubscriptionInput): Promise<string> {
  const ref = await addDoc(col(db, uid), newSubscriptionData(input))
  return ref.id
}

export async function updateSubscription(db: Firestore, uid: string, id: string, input: SubscriptionInput): Promise<void> {
  assertValid(input)
  await updateDoc(doc(col(db, uid), id), clean(input))
}

export async function cancelSubscription(db: Firestore, uid: string, id: string): Promise<void> {
  await updateDoc(doc(col(db, uid), id), { status: 'cancelled', cancelledAt: new Date().toISOString() })
}

/** Reactivating needs a due date today or later, so the system never charges for the past. */
export async function reactivateSubscription(db: Firestore, uid: string, id: string, nextDueDate: IsoDate): Promise<void> {
  if (nextDueDate < todayIso()) throw new Error('Next due date must be today or later.')
  await updateDoc(doc(col(db, uid), id), { status: 'active', nextDueDate, cancelledAt: deleteField() })
}

export const deleteSubscription = (db: Firestore, uid: string, id: string): Promise<void> =>
  deleteDoc(doc(col(db, uid), id))

/** Real-time list ordered by next due date. Returns the unsubscribe function. */
export function subscribeToSubscriptions(
  db: Firestore, uid: string,
  onData: (subs: SubscriptionWithId[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, uid), orderBy('nextDueDate')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Subscription) }))),
    onError,
  )
}
