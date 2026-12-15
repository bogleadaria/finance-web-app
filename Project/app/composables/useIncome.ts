import * as svc from '~~/services/incomeService'
import type { IncomeInput, IncomeWithId } from '~~/services/incomeService'

/** Real-time list of income: manual entries and money in from imported statements. */
export function useIncome() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const { getRate } = useFx()
  const income = useState<IncomeWithId[]>('income', () => [])
  const loading = useState('income-loading', () => true)
  const error = ref('')

  let stop: (() => void) | undefined
  watch(
    () => user.value?.uid,
    (uid) => {
      stop?.()
      if (!uid) { income.value = []; return }
      loading.value = true
      stop = svc.subscribeToIncome($db, uid, (l) => { income.value = l; loading.value = false }, (e) => { error.value = e.message; loading.value = false })
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())

  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  const quote = (i: IncomeInput) => (i.currency && i.currency !== 'RON' ? getRate(i.currency, i.date) : undefined)
  return {
    income, loading, error,
    create: async (i: IncomeInput) => svc.createIncome($db, uid(), i, await quote(i)),
    update: async (id: string, i: IncomeInput) => svc.updateIncome($db, uid(), id, i, await quote(i)),
    remove: (id: string) => svc.deleteIncome($db, uid(), id),
    validate: svc.validateIncome,
  }
}
