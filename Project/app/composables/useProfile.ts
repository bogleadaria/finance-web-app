import * as svc from '~~/services/profileService'
import type { EmailWithId, ProfileSettings } from '~~/services/profileService'
import type { UserProfile } from '~~/app/types'

export function useProfile() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const profile = useState<UserProfile | null>('profile', () => null)
  const emails = useState<EmailWithId[]>('emails', () => [])
  const error = ref('')

  const stops: (() => void)[] = []
  watch(
    () => user.value?.uid,
    (uid) => {
      stops.splice(0).forEach((s) => s())
      if (!uid) { profile.value = null; emails.value = []; return }
      const onError = (e: Error) => { error.value = e.message }
      stops.push(
        svc.subscribeToProfile($db, uid, (p) => { profile.value = p }, onError),
        svc.subscribeToEmails($db, uid, (l) => { emails.value = l }, onError),
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stops.splice(0).forEach((s) => s()))

  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  return { profile, emails, error, save: (s: ProfileSettings) => svc.updateSettings($db, uid(), s) }
}
