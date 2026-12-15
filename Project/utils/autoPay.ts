import type { Firestore } from 'firebase-admin/firestore'
import type { Subscription } from '../app/types/subscription'
import { getNextDueDate, toIsoDate } from './recurrence'
import { toStoredMoney, type FxQuote } from './money'
import { BASE_CURRENCY } from './currencies'

/** Upper bound of catch-up cycles per subscription per run, protects against bad data. */
const MAX_CYCLES = 400

export interface AutoPayResult {
  subscriptionsProcessed: number
  paymentsCreated: number
  /** Foreign-currency subscriptions skipped because no official rate was available. They are retried on the next run. */
  skippedNoRate: number
}

/** Returns the official rate valid on a date, or throws when none is available. */
export type RateProvider = (currency: string, date: string) => Promise<FxQuote>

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

class RateUnavailableError extends Error {}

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
  const pricedDueDate = current.nextDueDate

  let fx: FxQuote | undefined
  const currency = current.currency ?? BASE_CURRENCY
  if (currency !== BASE_CURRENCY) {
    if (!getRate) throw new RateUnavailableError(`No rate provider for ${currency}`)
    try {
      fx = await getRate(currency, pricedDueDate) // the rate valid on the due date
    } catch {
      throw new RateUnavailableError(`No rate for ${currency} on ${pricedDueDate}`)
    }
  }

  return db.runTransaction(async (tx) => {
    const sub = (await tx.get(ref)).data() as Subscription | undefined
    if (!sub || sub.status !== 'active' || sub.nextDueDate > today) return 'none'
    if (sub.nextDueDate !== pricedDueDate || (sub.currency ?? BASE_CURRENCY) !== currency || sub.amountCents !== current.amountCents) return 'retry'

    const dueDate = sub.nextDueDate
    const userRef = ref.parent.parent! // users/{uid}
    const paymentRef = ref.collection('payments').doc(dueDate)
    const expenseRef = userRef.collection('expenses').doc(`sub_${ref.id}_${dueDate}`)
    const nowIso = now.toISOString()
    // amountCents is always RON; foreign subscriptions also keep the original amount and the rate used
    const money = toStoredMoney(sub.amountCents, currency, fx)

    const paymentExists = (await tx.get(paymentRef)).exists
    if (!paymentExists) {
      tx.create(paymentRef, { paidAt: nowIso, ...money, expenseId: expenseRef.id, auto: true })
      tx.set(expenseRef, {
        ...money,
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
    return 'paid'
  })
}
