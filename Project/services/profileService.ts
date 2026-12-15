import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, type Firestore, type Unsubscribe } from 'firebase/firestore'
import type { EmailLog, UserProfile } from '../app/types'
import { MAX_REMINDER_DAYS } from '../utils/reminders'

export type EmailWithId = EmailLog & { id: string }
export interface ProfileSettings { displayName: string; emailReminders: boolean; reminderDaysBefore: number }

export function validateSettings(s: ProfileSettings): string[] {
  const errors: string[] = []
  if (s.displayName.trim().length > 60) errors.push('Name must have at most 60 characters.')
  if (!Number.isInteger(s.reminderDaysBefore) || s.reminderDaysBefore < 0 || s.reminderDaysBefore > MAX_REMINDER_DAYS) {
    errors.push(`Days before must be between 0 and ${MAX_REMINDER_DAYS}.`)
  }
  return errors
}

export async function updateSettings(db: Firestore, uid: string, s: ProfileSettings): Promise<void> {
  const errors = validateSettings(s)
  if (errors.length) throw new Error(errors.join(' '))
  await updateDoc(doc(db, 'users', uid), {
    displayName: s.displayName.trim(), emailReminders: s.emailReminders, reminderDaysBefore: s.reminderDaysBefore,
  })
}

export function subscribeToProfile(db: Firestore, uid: string, onData: (p: UserProfile | null) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(doc(db, 'users', uid), (s) => onData((s.data() as UserProfile | undefined) ?? null), onError)
}

/** The latest emails sent to the user (read-only: written by Cloud Functions). */
export function subscribeToEmails(db: Firestore, uid: string, onData: (l: EmailWithId[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(db, 'users', uid, 'emails'), orderBy('createdAt', 'desc'), limit(30)), (s) => {
    onData(s.docs.map((d) => ({ id: d.id, ...(d.data() as EmailLog) })))
  }, onError)
}
