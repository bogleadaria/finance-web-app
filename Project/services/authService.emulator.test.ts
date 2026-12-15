import { describe, it, expect } from 'vitest'
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc } from 'firebase/firestore'
import { register, login, logout } from './authService'

const app = initializeApp({ apiKey: 'demo-key', projectId: 'demo-app' })
const auth = getAuth(app)
const db = getFirestore(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)

describe('authService (emulator)', () => {
  const email = `u${Date.now()}@test.dev`
  it('registers, creates the profile, logs out and logs in again', async () => {
    const user = await register(auth, db, email, 'secret123', 'Geo')
    const snap = await getDoc(doc(db, 'users', user.uid))
    expect(snap.data()).toMatchObject({ email, displayName: 'Geo', emailReminders: true })
    await logout(auth)
    expect(auth.currentUser).toBeNull()
    expect((await login(auth, email, 'secret123')).uid).toBe(user.uid)
  })
  it('rejects a duplicate email and a wrong password', async () => {
    await expect(register(auth, db, email, 'secret123')).rejects.toMatchObject({ code: 'auth/email-already-in-use' })
    await expect(login(auth, email, 'wrongpass')).rejects.toMatchObject({ code: expect.stringMatching(/invalid-credential|wrong-password/) })
  })
})
