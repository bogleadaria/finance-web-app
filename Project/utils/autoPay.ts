import type { Firestore } from 'firebase-admin/firestore'
import type { Subscription } from '../app/types/subscription'
import { toIsoDate } from './recurrence'
import { isSameCharge, MAX_CYCLES, planCharge, priceCharge, RateUnavailableError, type RateProvider } from './autoPayPlan'

export type { RateProvider } from './autoPayPlan'

export interface AutoPayResult {
  subscriptionsProcessed: number
  paymentsCreated: number
  /** Foreign-currency subscriptions skipped because no official rate was available. They are retried on the next run. */
  skippedNoRate: number
}

/**
 * Pays every active subscription that is due today or earlier.
 * - Missed days are caught up, one payment per due date.
 * - Idempotent: the payment id is the due date, and each cycle runs in a transaction that
 *   re-reads the subscription, so running twice (or concurrently) never creates a duplicate.
 * - Cancelled subscriptions are skipped.
 */
export async function processDueSubscriptions(
  db: Firestore, now: Date = new Date(), getRate?: RateProvider,
): Promise<AutoPayResult> {
  const today = toIsoDate(now)
  // Only one inequality field, so no composite index is needed. Status is filtered below.
  const due = await db.collectionGroup('subscriptions').where('nextDueDate', '<=', today).get()
  const result: AutoPayResult = { subscriptionsProcessed: 0, paymentsCreated: 0, skippedNoRate: 0 }

  for (const snap of due.docs) {
    if ((snap.data() as Subscription).status !== 'active') continue
    let created = 0
    for (let i = 0; i < MAX_CYCLES; i++) {
      let outcome: CycleOutcome
      try {
        outcome = await payOneCycle(db, snap.ref, today, now, getRate)
      } catch (e) {
        if (e instanceof RateUnavailableError) { result.skippedNoRate++; break }
        throw e
      }
      if (outcome === 'none') break
      if (outcome === 'paid') created++
    }
    if (created) {
      result.subscriptionsProcessed++
      result.paymentsCreated += created
    }
  }
  return result
}

type CycleOutcome = 'paid' | 'none' | 'retry'

/**
 * Pays the current due date of one subscription.
 * The rate is fetched before the transaction (no network inside it). The transaction then checks the
 * due date is still the one we priced, otherwise another run got there first and we start over.
 */
async function payOneCycle(
  db: Firestore,
  ref: FirebaseFirestore.DocumentReference,
  today: string,
  now: Date,
  getRate?: RateProvider,
): Promise<CycleOutcome> {
  const current = (await ref.get()).data() as Subscription | undefined
  if (!current || current.status !== 'active' || current.nextDueDate > today) return 'none'
  const fx = await priceCharge(current, getRate)

  return db.runTransaction(async (tx) => {
    const sub = (await tx.get(ref)).data() as Subscription | undefined
    if (!sub || sub.status !== 'active' || sub.nextDueDate > today) return 'none'
    if (!isSameCharge(current, sub)) return 'retry'

    const plan = planCharge(sub, ref.id, now, fx)
    const userRef = ref.parent.parent! // users/{uid}
    const paymentRef = ref.collection('payments').doc(plan.paymentId)
    const expenseRef = userRef.collection('expenses').doc(plan.expenseId)
    if (!(await tx.get(paymentRef)).exists) {
      tx.create(paymentRef, plan.payment)
      tx.set(expenseRef, plan.expense)
    }
    tx.update(ref, plan.subscriptionUpdate)
    return 'paid'
  })
}
