import * as svc from '~~/services/budgetService'
import type { Budget } from '~~/app/types'

/** Total monthly budget and per-category limits (all in RON), in real time. */
export function useBudget() {
  const { $db } = useNuxtApp()
  const { user } = useAuth()
  const monthlyBudgetCents = useState<number | null>('budget-total', () => null)
  const limits = useState<Budget[]>('budget-limits', () => [])
  const error = ref('')

  const stops: (() => void)[] = []
  watch(
    () => user.value?.uid,
    (uid) => {
      stops.splice(0).forEach((s) => s())
      if (!uid) { monthlyBudgetCents.value = null; limits.value = []; return }
      const onError = (e: Error) => { error.value = e.message }
      stops.push(
        svc.subscribeToMonthlyBudget($db, uid, (c) => { monthlyBudgetCents.value = c }, onError),
        svc.subscribeToCategoryLimits($db, uid, (l) => { limits.value = l }, onError),
      )
    },
    { immediate: true },
  )
  onScopeDispose(() => stops.splice(0).forEach((s) => s()))

  const uid = () => { if (!user.value) throw new Error('Not logged in'); return user.value.uid }
  return {
    monthlyBudgetCents, limits, error,
    setTotal: (cents: number | null) => svc.setMonthlyBudget($db, uid(), cents),
    setLimit: (categoryId: string, cents: number) => svc.setCategoryLimit($db, uid(), categoryId, cents),
    removeLimit: (categoryId: string) => svc.removeCategoryLimit($db, uid(), categoryId),
  }
}
