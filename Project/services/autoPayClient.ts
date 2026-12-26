import { collection, doc, getDoc, getDocs, query, runTransaction, where, type DocumentReference, type Firestore } from 'firebase/firestore'
import type { Subscription } from '../app/types'
import { isSameCharge, MAX_CYCLES, planCharge, priceCharge, RateUnavailableError, type RateProvider } from '../utils/autoPayPlan'

export interface ClientAutoPayResult { paymentsCreated: number; skippedNoRate: number }

type Outcome = 'paid' | 'none' | 'retry'

async function payOneCycle(db: Firestore, ref: DocumentReference, uid: string, today: string, now: Date, getRate?: RateProvider): Promise<Outcome> {
  const snap = await getDoc(ref)
  const current = snap.data() as Subscription | undefined
  if (!current || current.status !== 'active' || current.nextDueDate > today) return 'none'
  const fx = await priceCharge(current, getRate) // before the transaction: no network inside it

  return runTransaction(db, async (tx) => {
    const sub = (await tx.get(ref)).data() as Subscription | undefined
    if (!sub || sub.status !== 'active' || sub.nextDueDate > today) return 'none' as Outcome
    if (!isSameCharge(current, sub)) return 'retry' as Outcome

    const plan = planCharge(sub, ref.id, now, fx)
    const paymentRef = doc(collection(ref, 'payments'), plan.paymentId)
    const expenseRef = doc(db, 'users', uid, 'expenses', plan.expenseId)
    if (!(await tx.get(paymentRef)).exists()) {
      tx.set(paymentRef, plan.payment)
      tx.set(expenseRef, plan.expense)
    }
    tx.update(ref, plan.subscriptionUpdate)
    return 'paid' as Outcome
  })
}

/**
 * Records every subscription charge that is due (today or earlier) for ONE user, as the scheduled
 * job does for everybody. It runs when the user opens the app, so it works without any server:
 * missed days are caught up, one payment per due date, and running it twice (two tabs, a scheduled job at
 * the same time) never creates a duplicate, because the payment id is the due date and each cycle runs in
 * a transaction that re-reads the subscription.
 */
export async function recordDueSubscriptions(db: Firestore, uid: string, getRate?: RateProvider, now: Date = new Date()): Promise<ClientAutoPayResult> {
  const today = now.toISOString().slice(0, 10)
  // One inequality only, so no composite index is needed. The status is checked in the code.
  const due = await getDocs(query(collection(db, 'users', uid, 'subscriptions'), where('nextDueDate', '<=', today)))
  const result: ClientAutoPayResult = { paymentsCreated: 0, skippedNoRate: 0 }
  for (const d of due.docs) {
    if ((d.data() as Subscription).status !== 'active') continue
    for (let i = 0; i < MAX_CYCLES; i++) {
      let outcome: Outcome
      try {
        outcome = await payOneCycle(db, d.ref, uid, today, now, getRate)
      } catch (e) {
        if (e instanceof RateUnavailableError) { result.skippedNoRate++; break }
        throw e
      }
      if (outcome === 'none') break
      if (outcome === 'paid') result.paymentsCreated++
    }
  }
  return result
}
