import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  type Auth,
  type User,
  type Unsubscribe,
} from 'firebase/auth'
import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore'
import type { UserProfile } from '../app/types'

/** Creates users/{uid} the first time a user signs in. Never overwrites an existing profile. */
async function ensureProfile(db: Firestore, user: User, displayName?: string): Promise<void> {
  const ref = doc(db, 'users', user.uid)
  if ((await getDoc(ref)).exists()) return
  const profile: UserProfile = {
    email: user.email ?? '',
    currency: 'EUR',
    reminderDaysBefore: 3,
    emailReminders: true,
    createdAt: new Date().toISOString(),
    // Firestore rejects undefined, so only set displayName when there is one
    ...((displayName ?? user.displayName) ? { displayName: (displayName ?? user.displayName)! } : {}),
  }
  await setDoc(ref, profile)
}

export async function register(auth: Auth, db: Firestore, email: string, password: string, displayName?: string): Promise<User> {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password)
  if (displayName?.trim()) await updateProfile(user, { displayName: displayName.trim() })
  await ensureProfile(db, user, displayName?.trim())
  return user
}

export async function login(auth: Auth, email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(auth, email.trim(), password)).user
}

export async function loginWithGoogle(auth: Auth, db: Firestore): Promise<User> {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider())
  await ensureProfile(db, user)
  return user
}

export const logout = (auth: Auth): Promise<void> => signOut(auth)

export const resetPassword = (auth: Auth, email: string): Promise<void> =>
  sendPasswordResetEmail(auth, email.trim())

export const onAuthChange = (auth: Auth, cb: (user: User | null) => void): Unsubscribe =>
  onAuthStateChanged(auth, cb)

const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'This email address is not valid.',
  'auth/missing-password': 'Please enter your password.',
  'auth/weak-password': 'The password must have at least 6 characters.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/too-many-requests': 'Too many attempts. Try again later.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed.',
}

/** Turns a Firebase error into text that is safe to show to the user. */
export function authErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code
  return (code && MESSAGES[code]) || 'Something went wrong. Please try again.'
}
