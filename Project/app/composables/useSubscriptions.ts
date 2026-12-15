import * as svc from '~~/services/subscriptionService'
import type { SubscriptionInput, SubscriptionWithId } from '~~/services/subscriptionService'

/** Real-time list of the logged-in user's subscriptions plus the actions on them. */
export function useSubscriptions() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const subscriptions = useState<SubscriptionWithId[]>('subscriptions', () => [])
  const loading = useState('subscriptions-loading', () => true)
  const error = ref('')

  let stop: (() => void) | undefined
  watch(
    () => user.value?.uid,
    (uid) => {
      stop?.()
      if (!uid) { subscriptions.value = []; return }
      loading.value = true
      stop = svc.subscribeToSubscriptions(
        $db, uid,
        (list) => { subscriptions.value = list; loading.value = false },
        (e) => { error.value = e.message; loading.value = false },
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())

  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  return {
    subscriptions, loading, error,
    create: (i: SubscriptionInput) => svc.createSubscription($db, uid(), i),
    update: (id: string, i: SubscriptionInput) => svc.updateSubscription($db, uid(), id, i),
    cancel: (id: string) => svc.cancelSubscription($db, uid(), id),
    reactivate: (id: string, date: string) => svc.reactivateSubscription($db, uid(), id, date),
    remove: (id: string) => svc.deleteSubscription($db, uid(), id),
    validate: svc.validateSubscription,
  }
}
