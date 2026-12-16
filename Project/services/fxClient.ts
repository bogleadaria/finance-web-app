import { collection, getDocs, limit, orderBy, query, where, type Firestore } from 'firebase/firestore'
import type { FxDay } from '../app/types'
import { BASE_CURRENCY } from '../utils/currencies'
import type { FxQuote } from '../utils/money'

/** BNR skips weekends and holidays (a long holiday is up to 5 days). A stored day older than this is not a valid rate. */
export const MAX_RATE_AGE_DAYS = 6
const dayNumber = (d: string) => Math.round(Date.parse(d) / 864e5)

/**
 * Official BNR rate valid on `date`, read from Firestore (fxRates/{day}).
 * The rates are written by the scheduled job (Admin SDK): browsers cannot call BNR because it sends no CORS headers.
 * The rate of the last published day on or before `date` is used. Throws when the data is missing or too old,
 * so a wrong rate is never saved silently.
 */
export async function readStoredRate(db: Firestore, currency: string, date: string): Promise<FxQuote> {
  if (currency === BASE_CURRENCY) return { rate: 1, rateDate: date }
  const today = new Date().toISOString().slice(0, 10)
  const wanted = date > today ? today : date // no rates for the future
  const snap = await getDocs(query(collection(db, 'fxRates'), where('date', '<=', wanted), orderBy('date', 'desc'), limit(1)))
  const day = snap.docs[0]?.data() as FxDay | undefined
  const rate = day?.rates?.[currency]
  if (!day || !rate) throw new Error(`No BNR rate stored for ${currency}. Run the rates job (see DEPLOY.md).`)
  if (dayNumber(wanted) - dayNumber(day.date) > MAX_RATE_AGE_DAYS) {
    throw new Error(`The stored BNR rates are out of date (latest ${day.date}). Run the rates job (see DEPLOY.md).`)
  }
  return { rate, rateDate: day.date }
}
