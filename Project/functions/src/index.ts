import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onRequest, onCall, HttpsError } from 'firebase-functions/v2/https'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { processDueSubscriptions } from '../../utils/autoPay'
import { getRateForDate, refreshToday } from '../../utils/fxRates'
import { firestoreFxStore, fetchTextFromBnr } from '../../utils/fxStoreAdmin'
import { isSupportedCurrency } from '../../utils/currencies'
import { mailerFromEnv } from '../../utils/mailer'
import { sendDueReminders, sendWelcomeEmail } from '../../utils/notifyJobs'

initializeApp()

// Region of every function. Triggers on Firestore must run in the same region as the database,
// so set FUNCTIONS_REGION in functions/.env (for example europe-west1) and NUXT_PUBLIC_FUNCTIONS_REGION in Project/.env.
setGlobalOptions({ region: process.env.FUNCTIONS_REGION?.trim() || 'us-central1' })

/**
 * Email settings come from functions/.env.local (not committed):
 *   GMAIL_USER=contact.billbuddy1@gmail.com and GMAIL_APP_PASSWORD=...   send through Gmail (takes priority)
 *   RESEND_API_KEY=re_...                 alternative to Gmail; without either, emails only go to the in-app outbox (Settings page)
 *   MAIL_FROM=BillBuddy <you@yourdomain>  with Gmail the sender is always the Gmail account; Resend's test sender only reaches your own address
 *   APP_URL=http://localhost:3000         used for the links in emails
 */
const mailer = () => mailerFromEnv(process.env)
const appUrl = () => process.env.APP_URL?.trim() || 'http://localhost:3000'

const rateProvider = () => {
  const store = firestoreFxStore(getFirestore())
  return async (currency: string, date: string) => {
    const r = await getRateForDate(store, fetchTextFromBnr, currency, date)
    return { rate: r.rate, rateDate: r.rateDate }
  }
}

/** Pays due subscriptions first (so their dates move on), then sends the reminders. */
async function runDailyJobs() {
  const db = getFirestore()
  const autoPay = await processDueSubscriptions(db, new Date(), rateProvider())
  const reminders = await sendDueReminders(db, mailer(), appUrl())
  if (reminders.failures.length) console.error('Reminder failures', reminders.failures)
  return { autoPay, reminders }
}

/** Every morning at 07:00 Bucharest time: automatic subscription payments and reminder emails. */
export const dailyJobs = onSchedule({ schedule: '0 7 * * *', timeZone: 'Europe/Bucharest' }, async () => {
  console.log('dailyJobs', JSON.stringify(await runDailyJobs()))
})

/** Welcome email when a profile is created (email/password or Google, both create users/{uid}). */
export const welcomeEmail = onDocumentCreated('users/{uid}', async (event) => {
  await sendWelcomeEmail(getFirestore(), event.params.uid, mailer(), appUrl())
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
 * Local testing only: the emulator does not run schedules, so this runs the daily job on demand.
 * It refuses to run outside the emulator, so it can never be called on a deployed project.
 */
export const runDailyJobsNow = onRequest({ cors: true }, async (_req, res) => {
  if (process.env.FUNCTIONS_EMULATOR !== 'true') {
    res.status(404).send('Not found')
    return
  }
  res.json(await runDailyJobs())
})
