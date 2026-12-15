import type { Firestore } from 'firebase-admin/firestore'
import type { Subscription } from '../app/types/subscription'
import { getNextDueDate, toIsoDate } from './recurrence'

/** Upper bound of catch-up cycles per subscription per run, protects against bad data. */
const MAX_CYCLES = 400

export interface AutoPayResult {
  subscriptionsProcessed: number
  paymentsCreated: number
}

/**
 * Pays every active subscription that is due today or earlier.
 * - Missed days are caught up, one payment per due date.
 * - Idempotent: the payment id is the due date, and each cycle runs in a transaction that
 *   re-reads the subscription, so running twice (or concurrently) never creates a duplicate.
 * - Cancelled subscriptions are skipped.
 */
export async function processDueSubscriptions(db: Firestore, now: Date = new Date()): Promise<AutoPayResult> {
  const today = toIsoDate(now)
  // Only one inequality field, so no composite index is needed. Status is filtered below.
  const due = await db.collectionGroup('subscriptions').where('nextDueDate', '<=', today).get()
  const result: AutoPayResult = { subscriptionsProcessed: 0, paymentsCreated: 0 }

  for (const snap of due.docs) {
    if ((snap.data() as Subscription).status !== 'active') continue
    let created = 0
    for (let i = 0; i < MAX_CYCLES; i++) {
      const paid = await payOneCycle(db, snap.ref, today, now)
      if (!paid) break
      created++
    }
    if (created) {
      result.subscriptionsProcessed++
      result.paymentsCreated += created
    }
  }
  return result
}

/** Pays the current due date of one subscription. Returns false when nothing is due. */
async function payOneCycle(
  db: Firestore,
  ref: FirebaseFirestore.DocumentReference,
  today: string,
  now: Date,
): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const sub = (await tx.get(ref)).data() as Subscription | undefined
    if (!sub || sub.status !== 'active' || sub.nextDueDate > today) return false

    const dueDate = sub.nextDueDate
    const userRef = ref.parent.parent! // users/{uid}
    const paymentRef = ref.collection('payments').doc(dueDate)
    const expenseRef = userRef.collection('expenses').doc(`sub_${ref.id}_${dueDate}`)
    const nowIso = now.toISOString()

    const paymentExists = (await tx.get(paymentRef)).exists
    if (!paymentExists) {
      tx.create(paymentRef, { paidAt: nowIso, amountCents: sub.amountCents, expenseId: expenseRef.id, auto: true })
      tx.set(expenseRef, {
        amountCents: sub.amountCents,
        date: dueDate,
        categoryId: sub.categoryId,
        description: sub.name,
        source: 'subscription',
        subscriptionId: ref.id,
        createdAt: nowIso,
      })
    }
    tx.update(ref, {
      nextDueDate: getNextDueDate(dueDate, sub.cycle),
      lastAutoPaidAt: nowIso,
    })
    return true
  })
}
