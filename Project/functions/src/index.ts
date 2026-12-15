import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onRequest, onCall, HttpsError } from 'firebase-functions/v2/https'
import { processDueSubscriptions } from '../../utils/autoPay'
import { getRateForDate, refreshToday } from '../../utils/fxRates'
import { firestoreFxStore, fetchTextFromBnr } from '../../utils/fxStoreAdmin'
import { isSupportedCurrency } from '../../utils/currencies'

initializeApp()

const rateProvider = () => {
  const store = firestoreFxStore(getFirestore())
  return async (currency: string, date: string) => {
    const r = await getRateForDate(store, fetchTextFromBnr, currency, date)
    return { rate: r.rate, rateDate: r.rateDate }
  }
}

/** Production: runs every day at 00:05 UTC and pays every due subscription. */
export const dailyAutoPay = onSchedule({ schedule: '5 0 * * *', timeZone: 'UTC' }, async () => {
  await processDueSubscriptions(getFirestore(), new Date(), rateProvider())
})

/** BNR publishes around 13:00 Bucharest time on business days. Store the new rates right after. */
export const dailyRates = onSchedule({ schedule: '30 13,15 * * 1-5', timeZone: 'Europe/Bucharest' }, async () => {
  await refreshToday(firestoreFxStore(getFirestore()), fetchTextFromBnr)
})

/** The app asks for the official BNR rate of a currency on a date. Browsers cannot call BNR directly (no CORS). */
export const getRate = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Log in first.')
  const { currency, date } = (request.data ?? {}) as { currency?: string; date?: string }
  if (!isSupportedCurrency(currency) || typeof date !== 'string') throw new HttpsError('invalid-argument', 'Unsupported currency or date.')
  try {
    return await rateProvider()(currency!, date)
  } catch (e) {
    console.error('getRate failed', e)
    throw new HttpsError('unavailable', 'Exchange rate is not available right now. Try again later.')
  }
})

/**
 * Local testing only: the emulator does not run schedules, so this runs the same job on demand.
 * It refuses to run outside the emulator, so it can never be called on a deployed project.
 */
export const runAutoPay = onRequest({ cors: true }, async (_req, res) => {
  if (process.env.FUNCTIONS_EMULATOR !== 'true') {
    res.status(404).send('Not found')
    return
  }
  res.json(await processDueSubscriptions(getFirestore(), new Date(), rateProvider()))
})
