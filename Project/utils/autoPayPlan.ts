import type { Subscription } from '../app/types/subscription'
import { BASE_CURRENCY } from './currencies'
import { toStoredMoney, type FxQuote } from './money'
import { getNextDueDate } from './recurrence'

/** Thrown when a foreign-currency subscription cannot be priced yet. It is skipped and retried later. */
export class RateUnavailableError extends Error {}

/** Returns the official rate valid on a date, or throws when none is available. */
export type RateProvider = (currency: string, date: string) => Promise<FxQuote>

/** Upper bound of catch-up cycles per subscription per run, protects against bad data. */
export const MAX_CYCLES = 400

export interface ChargePlan {
  dueDate: string
  /** users/{uid}/subscriptions/{id}/payments/{paymentId}: the due date, which makes a repeated run harmless */
  paymentId: string
  expenseId: string
  payment: Record<string, unknown>
  expense: Record<string, unknown>
  /** Fields to update on the subscription */
  subscriptionUpdate: { nextDueDate: string; lastAutoPaidAt: string }
}

/** The rate for one charge, fetched BEFORE the database transaction (no network inside a transaction). */
export async function priceCharge(sub: Subscription, getRate?: RateProvider): Promise<FxQuote | undefined> {
  const currency = sub.currency ?? BASE_CURRENCY
  if (currency === BASE_CURRENCY) return undefined
  if (!getRate) throw new RateUnavailableError(`No rate provider for ${currency}`)
  try {
    return await getRate(currency, sub.nextDueDate) // the rate valid on the due date
  } catch {
    throw new RateUnavailableError(`No rate for ${currency} on ${sub.nextDueDate}`)
  }
}

/**
 * Everything to write for the current due date of a subscription. Pure: the Admin SDK (scheduled job)
 * and the web SDK (the app, when it is opened) both apply this plan inside a transaction.
 * amountCents is always RON; a foreign subscription also keeps the original amount and the rate used.
 */
export function planCharge(sub: Subscription, subscriptionId: string, now: Date, fx?: FxQuote): ChargePlan {
  const dueDate = sub.nextDueDate
  const nowIso = now.toISOString()
  const money = toStoredMoney(sub.amountCents, sub.currency, fx)
  const expenseId = `sub_${subscriptionId}_${dueDate}`
  return {
    dueDate,
    paymentId: dueDate,
    expenseId,
    payment: { paidAt: nowIso, ...money, expenseId, auto: true },
    expense: { ...money, date: dueDate, categoryId: sub.categoryId, description: sub.name, source: 'subscription', subscriptionId, createdAt: nowIso },
    subscriptionUpdate: { nextDueDate: getNextDueDate(dueDate, sub.cycle), lastAutoPaidAt: nowIso },
  }
}

/** The charge priced earlier is still the one in the database (nobody paid or edited it in between). */
export const isSameCharge = (priced: Subscription, now: Subscription): boolean =>
  now.nextDueDate === priced.nextDueDate && (now.currency ?? BASE_CURRENCY) === (priced.currency ?? BASE_CURRENCY) && now.amountCents === priced.amountCents
