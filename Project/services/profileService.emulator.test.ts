import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { register } from './authService'
import { updateSettings } from './profileService'

const app = initializeApp({ apiKey: 'demo-key', projectId: process.env.GCLOUD_PROJECT ?? 'demo-app' }, 'profile')
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
const newUser = () => register(auth, db, `p${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.dev`, 'secret123')

describe('profile settings (emulator)', () => {
  it('saves reminder settings and validates them', async () => {
    const u = await newUser()
    await updateSettings(db, u.uid, { displayName: ' Geo ', emailReminders: false, reminderDaysBefore: 5 })
    expect((await getDoc(doc(db, 'users', u.uid))).data()).toMatchObject({ displayName: 'Geo', emailReminders: false, reminderDaysBefore: 5 })
    await expect(updateSettings(db, u.uid, { displayName: 'x', emailReminders: true, reminderDaysBefore: 99 })).rejects.toThrow(/between 0 and 30/)
  })

  it('security rules: the app can read but not forge or delete reminder records and the email log', async () => {
    const u = await newUser()
    await expect(setDoc(doc(db, 'users', u.uid, 'notifications', 'bill_x_2026-11-12'), { type: 'bill' })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(deleteDoc(doc(db, 'users', u.uid, 'notifications', 'bill_x_2026-11-12'))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(setDoc(doc(db, 'users', u.uid, 'emails', 'e1'), { subject: 'fake' })).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await getDoc(doc(db, 'users', u.uid, 'emails', 'e1'))).exists()).toBe(false) // reading is allowed
    // everything else still works for the owner
    await setDoc(doc(db, 'users', u.uid, 'expenses', 'x'), { amountCents: 1 })
    await setDoc(doc(db, 'users', u.uid, 'bills', 'b', 'payments', 'p'), { amountCents: 1 })
    // the BNR rates can be read by a logged-in user but only the scheduled job can write them; the cache bookkeeping is server-only
    expect((await getDoc(doc(db, 'fxRates', '2026-11-10'))).exists()).toBe(false)
    await expect(setDoc(doc(db, 'fxRates', '2026-11-10'), { date: '2026-11-10' })).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(getDoc(doc(db, 'fxMeta', 'years'))).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
