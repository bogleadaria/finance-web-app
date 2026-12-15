import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onRequest } from 'firebase-functions/v2/https'
import { processDueSubscriptions } from '../../utils/autoPay'

initializeApp()

/** Production: runs every day at 00:05 UTC and pays every due subscription. */
export const dailyAutoPay = onSchedule({ schedule: '5 0 * * *', timeZone: 'UTC' }, async () => {
  await processDueSubscriptions(getFirestore())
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
  res.json(await processDueSubscriptions(getFirestore()))
})
