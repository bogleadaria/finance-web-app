import * as svc from '~~/services/expenseService'
import type { ExpenseInput, ExpenseWithId } from '~~/services/expenseService'

/** Real-time list of every expense: manual ones and those created by bills and subscriptions. */
export function useExpenses() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const expenses = useState<ExpenseWithId[]>('expenses', () => [])
  const loading = useState('expenses-loading', () => true)
  const error = ref('')

  let stop: (() => void) | undefined
  watch(
    () => user.value?.uid,
    (uid) => {
      stop?.()
      if (!uid) { expenses.value = []; return }
      loading.value = true
      stop = svc.subscribeToExpenses(
        $db, uid,
        (l) => { expenses.value = l; loading.value = false },
        (e) => { error.value = e.message; loading.value = false },
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stop?.())

  const { getRate } = useFx()
  const quote = (i: ExpenseInput) => (i.currency && i.currency !== 'RON' ? getRate(i.currency, i.date) : undefined)
  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  return {
    expenses, loading, error,
    create: async (i: ExpenseInput) => svc.createExpense($db, uid(), i, await quote(i)),
    update: async (id: string, i: ExpenseInput) => svc.updateExpense($db, uid(), id, i, await quote(i)),
    remove: (id: string) => svc.deleteExpense($db, uid(), id),
    validate: svc.validateExpense,
  }
}
