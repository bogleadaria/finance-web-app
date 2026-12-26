import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, setDoc } from 'firebase/firestore'
import { initializeApp as adminInit, getApps as adminApps } from 'firebase-admin/app'
import { getFirestore as adminFirestore } from 'firebase-admin/firestore'
import { register } from './authService'
import { readStoredRate } from './fxClient'

const project = process.env.GCLOUD_PROJECT ?? 'demo-app'
const app = initializeApp({ apiKey: 'demo-key', projectId: project }, 'fxclient')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const admin = adminFirestore(adminApps()[0] ?? adminInit({ projectId: project }))

const today = new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)

describe('readStoredRate (app, emulator)', () => {
  it('reads the rate of the last published day on or before the date', async () => {
    // BNR has no rate on weekends: the stored day two days earlier applies
    await admin.doc(`fxRates/${daysAgo(2)}`).set({ date: daysAgo(2), source: 'BNR', rates: { EUR: 5.3452, HUF: 0.014529 } })
    await admin.doc(`fxRates/${daysAgo(1)}`).delete()
    await register(auth, db, `fx${Date.now()}@test.dev`, 'secret123')
    expect(await readStoredRate(db, 'EUR', today)).toMatchObject({ rate: 5.3452, rateDate: daysAgo(2) })
    expect(await readStoredRate(db, 'HUF', daysAgo(2))).toMatchObject({ rate: 0.014529 })
    expect(await readStoredRate(db, 'EUR', '2999-01-01')).toMatchObject({ rateDate: daysAgo(2) }) // the future is clamped to today
    expect(await readStoredRate(db, 'RON', today)).toEqual({ rate: 1, rateDate: today })
  })

  it('refuses a missing currency and rates that are too old, instead of guessing', async () => {
    await register(auth, db, `fx${Date.now()}b@test.dev`, 'secret123')
    await expect(readStoredRate(db, 'CHF', today)).rejects.toThrow(/No BNR rate stored for CHF/)
    await expect(readStoredRate(db, 'EUR', '2000-01-01')).rejects.toThrow(/No BNR rate stored|out of date/)
    await admin.doc(`fxRates/2001-05-04`).set({ date: '2001-05-04', source: 'BNR', rates: { EUR: 1.1 } })
    await expect(readStoredRate(db, 'EUR', '2001-05-20')).rejects.toThrow(/out of date \(latest 2001-05-04\)/)
    await expect(readStoredRate(db, 'EUR', '2001-05-09')).resolves.toMatchObject({ rate: 1.1 })
  })

  it('needs a login, and the app can never write rates', async () => {
    const { signOut } = await import('firebase/auth')
    await signOut(auth)
    await expect(readStoredRate(db, 'EUR', today)).rejects.toMatchObject({ code: 'permission-denied' })
    await register(auth, db, `fx${Date.now()}c@test.dev`, 'secret123')
    await expect(setDoc(doc(db, 'fxRates', '2000-01-01'), { date: '2000-01-01', rates: { EUR: 1 } })).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
