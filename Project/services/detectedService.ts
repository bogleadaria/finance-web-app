import { collection, doc, getDoc, onSnapshot, orderBy, query, updateDoc, writeBatch, type Firestore, type Unsubscribe } from 'firebase/firestore'
import type { DetectedSubscription } from '../app/types'
import { getNextDueDate } from '../utils/recurrence'
import { matchCatalog, normalizeMerchant } from '../utils/merchantCatalog'
import { newSubscriptionData, subscriptionsCollection, type SubscriptionInput } from './subscriptionService'

export type DetectedWithId = DetectedSubscription & { id: string }

const col = (db: Firestore, uid: string) => collection(db, 'users', uid, 'detected')
const todayIso = () => new Date().toISOString().slice(0, 10)

export function subscribeToDetected(db: Firestore, uid: string, onData: (l: DetectedWithId[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(query(col(db, uid), orderBy('score', 'desc')), (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as DetectedSubscription) })))
  }, onError)
}

/** What the review form starts with. A date that has passed since the detection is rolled forward. */
export function toSubscriptionInput(d: DetectedSubscription, today: string = todayIso()): SubscriptionInput {
  let next = d.nextDueDate
  for (let i = 0; i < 200 && next < today; i++) next = getNextDueDate(next, d.cycle)
  return { name: d.name, amountCents: d.amountCents, currency: d.currency ?? 'RON', cycle: d.cycle, nextDueDate: next, categoryId: d.categoryId ?? 'other' }
}

/** A proposal for something the user already tracks (same service), so they can merge instead of duplicating. */
export function findTrackedSubscription<S extends { id: string; name: string; status: string }>(d: DetectedSubscription, subs: S[]): S | undefined {
  const name = normalizeMerchant(d.name)
  return subs.find((s) => {
    if (s.status !== 'active') return false
    const n = normalizeMerchant(s.name)
    if (n && name && (n === name || n.includes(name) || name.includes(n))) return true
    return !!d.catalogId && matchCatalog(s.name)?.id === d.catalogId
  })
}

/** Creates a normal, automatically paid subscription from a proposal and marks the proposal as confirmed. */
export async function confirmDetected(db: Firestore, uid: string, id: string, input?: SubscriptionInput): Promise<string> {
  const ref = doc(col(db, uid), id)
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('This proposal no longer exists.')
  const d = snap.data() as DetectedSubscription
  if (d.status !== 'pending') throw new Error('This proposal was already handled.')

  const subRef = doc(subscriptionsCollection(db, uid))
  const batch = writeBatch(db)
  batch.set(subRef, newSubscriptionData(input ?? toSubscriptionInput(d), 'detected'))
  batch.update(ref, { status: 'confirmed', subscriptionId: subRef.id })
  await batch.commit()
  return subRef.id
}

/** Remembered: the same merchant is not proposed again after new imports. */
export const dismissDetected = (db: Firestore, uid: string, id: string): Promise<void> =>
  updateDoc(doc(col(db, uid), id), { status: 'dismissed' })

/** Already tracked: link the proposal to the existing subscription and create nothing. */
export async function mergeDetected(db: Firestore, uid: string, id: string, subscriptionId: string): Promise<void> {
  if (!(await getDoc(doc(subscriptionsCollection(db, uid), subscriptionId))).exists()) throw new Error('That subscription no longer exists.')
  await updateDoc(doc(col(db, uid), id), { status: 'confirmed', mergedIntoId: subscriptionId })
}

/** Confirms every pending proposal as detected. One that fails does not stop the others. */
export async function confirmAll(db: Firestore, uid: string, items: DetectedWithId[]) {
  const failed: { name: string; message: string }[] = []
  let confirmed = 0
  for (const d of items.filter((x) => x.status === 'pending')) {
    try { await confirmDetected(db, uid, d.id); confirmed++ } catch (e) { failed.push({ name: d.name, message: (e as Error).message }) }
  }
  return { confirmed, failed }
}
