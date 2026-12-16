import { recordDueSubscriptions } from '~~/services/autoPayClient'

/**
 * Records the subscription charges that are due when the user opens the app (once per login).
 * This is what keeps subscriptions "paid automatically" without any server: it catches up every missed
 * due date and is safe to run any number of times. A scheduled job does the same for everybody, when configured.
 */
export function useAutoPay() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const { getRate } = useFx()
  const lastRun = useState<{ paymentsCreated: number; skippedNoRate: number } | null>('autopay-last', () => null)
  const ranFor = useState<string>('autopay-uid', () => '')

  async function run() {
    const uid = user.value?.uid
    if (!uid || ranFor.value === uid) return
    ranFor.value = uid
    try {
      lastRun.value = await recordDueSubscriptions($db, uid, getRate)
    } catch (e) {
      ranFor.value = '' // try again next time
      console.error('Recording subscription payments failed', e)
    }
  }
  return { lastRun, run }
}
