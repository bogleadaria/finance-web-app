import { readFileSync } from 'node:fs'
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { processDueSubscriptions } from '../../utils/autoPay'
import { syncBnrRates, bucharestHour } from '../../utils/bnrSync'
import { getRateForDate } from '../../utils/fxRates'
import { firestoreFxStore, fetchTextFromBnr } from '../../utils/fxStoreAdmin'
import { mailerFromEnv } from '../../utils/mailer'
import { sendDueReminders, sendPendingWelcomeEmails } from '../../utils/notifyJobs'

/**
 * The daily jobs, for projects on the free Firebase plan (no Cloud Functions). Runs on GitHub Actions.
 * Needs a service account: FIREBASE_SERVICE_ACCOUNT (the JSON) or FIREBASE_SERVICE_ACCOUNT_FILE (a path).
 * Optional: GMAIL_USER + GMAIL_APP_PASSWORD (or RESEND_API_KEY), MAIL_FROM, APP_URL (without a key, emails are only stored in the in-app outbox).
 * Every step is safe to repeat, so the workflow can run as often as needed.
 */
async function main() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT || (process.env.FIREBASE_SERVICE_ACCOUNT_FILE ? readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8') : '')
  if (!json) throw new Error('Set FIREBASE_SERVICE_ACCOUNT (the service account JSON) or FIREBASE_SERVICE_ACCOUNT_FILE.')
  const account = JSON.parse(json)
  initializeApp({ credential: cert(account), projectId: account.project_id })
  const db = getFirestore()
  const now = new Date()
  const mailer = mailerFromEnv(process.env)
  const appUrl = process.env.APP_URL?.trim() || `https://${account.project_id}.web.app`
  // `--only=rates` fills just the BNR rates (no payments, no emails): the safe first run after deploying
  const onlyRates = process.argv.includes('--only=rates')
  const failures: string[] = []
  const step = async <T>(name: string, fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      const r = await fn()
      console.log(`✔ ${name}`, JSON.stringify(r))
      return r
    } catch (e) {
      failures.push(`${name}: ${(e as Error).message}`)
      console.error(`✘ ${name}:`, (e as Error).message)
      return undefined
    }
  }

  // 1. Official BNR rates into Firestore: the app reads them from there (browsers cannot call BNR)
  const fxStore = firestoreFxStore(db)
  await step('BNR rates', () => syncBnrRates(fxStore, fetchTextFromBnr, now))
  if (onlyRates) {
    if (failures.length) { console.error(`\n${failures.join('\n')}`); process.exit(1) }
    return
  }
  // 2. Subscription payments that came due, for every user
  await step('Subscription payments', async () => {
    const r = await processDueSubscriptions(db, now, async (currency, date) => {
      const q = await getRateForDate(fxStore, fetchTextFromBnr, currency, date, now)
      return { rate: q.rate, rateDate: q.rateDate }
    })
    if (r.skippedNoRate) throw new Error(`${r.skippedNoRate} foreign-currency subscription(s) skipped: no rate`)
    return r
  })
  // 3. Welcome emails for new accounts
  const welcome = await step('Welcome emails', () => sendPendingWelcomeEmails(db, mailer, appUrl, now))
  if (welcome?.failures.length) failures.push(`Welcome emails: ${welcome.failures.map((f) => f.error).join('; ')}`)
  // 4. Reminders, only from 07:00 in Bucharest so nobody is emailed at night
  if (bucharestHour(now) >= 7) {
    const reminders = await step('Reminders', () => sendDueReminders(db, mailer, appUrl, now))
    if (reminders?.failures.length) failures.push(`Reminders: ${reminders.failures.map((f) => f.error).join('; ')}`)
  } else {
    console.log('– Reminders: waiting for 07:00 Bucharest time')
  }

  if (failures.length) {
    console.error(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`)
    process.exit(1)
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
